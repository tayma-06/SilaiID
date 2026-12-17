"""Inbound AppLink Subscriber Notification callback.

AppLink POSTs here (the "Subscription Notification URL" in the portal) whenever
a subscription is created or removed, including changes we did not initiate.
This endpoint only mirrors the reported state. It never calls /subscription/send,
so it cannot register, activate, charge or bill a subscriber.

Contract: https://github.com/hSenidMobileCPaaS/Applink-as-a-skill (references/07-callbacks.md, 04-subscription.md).
AppLink signs nothing, so we validate applicationId and the shared password in
the body in constant time, plus an optional source-IP allowlist. Every payload,
including invalid ones, is acknowledged with S1000 unless durable processing of
a valid event fails; invalid notifications are discarded.
"""
import hashlib
import ipaddress
import json
import os
import secrets
from datetime import datetime, timezone
from threading import RLock
from typing import Literal

from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, ValidationError
from sqlmodel import Session, select
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError

from .applink import configured, normalize_address

lock = RLock()
KIND = 'subscription_status'
OWNER = 'system:applink'
ACK = {'statusCode': 'S1000', 'statusDetail': 'Success'}
STATES = frozenset({'INITIAL', 'REG_PENDING', 'TRIAL', 'REGISTERED', 'UNREGISTERED', 'TEMPORARY_BLOCKED'})
MAX_EVENTS = 50


def ack():
    return JSONResponse(ACK, status_code=200)


def now():
    return datetime.now(timezone.utc).isoformat()


def parse_timestamp(raw):
    """Accept the documented 10-digit or 14-digit callback timestamps."""
    if not isinstance(raw, str):
        return None
    try:
        if len(raw) == 14 and raw.isdigit():
            return datetime.strptime(raw, '%Y%m%d%H%M%S')
        if len(raw) == 10 and raw.isdigit():
            return datetime.strptime(raw, '%y%m%d%H%M')
    except ValueError:
        return None
    return None


class SubscriptionEvent(BaseModel):
    timeStamp: str = Field(pattern=r'^(?:\d{10}|\d{14})$')
    version: str = Field(min_length=1, max_length=10)
    applicationId: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=1, max_length=512)
    subscriberId: str = Field(min_length=1, max_length=64)
    frequency: Literal['daily', 'weekly', 'monthly', 'yearly']
    status: str = Field(min_length=1, max_length=24)


def callback_peer(request):
    try:
        hops = max(0, int(os.getenv('APPLINK_TRUSTED_PROXY_HOPS', '0')))
    except ValueError:
        hops = 0
    if not hops:
        return request.client.host if request.client else None
    chain = [part.strip() for part in request.headers.get('X-Forwarded-For', '').split(',') if part.strip()]
    return chain[-hops] if len(chain) >= hops else None


def ip_permitted(request):
    networks = [part.strip() for part in os.getenv('APPLINK_CALLBACK_ALLOWED_IPS', '').split(',') if part.strip()]
    if not networks:
        # Not configured yet: the shared applicationId/password still authenticate.
        return True
    try:
        peer = ipaddress.ip_address(callback_peer(request))
        return any(peer in ipaddress.ip_network(network) for network in networks)
    except (ValueError, AttributeError, TypeError):
        return False


def authorized(event, request):
    expected_app = configured('APPLINK_APP_ID', 'APPLINK_APPLICATION_ID')
    expected_password = os.getenv('APPLINK_PASSWORD', '')
    if not expected_app or not expected_password or not ip_permitted(request):
        return False
    return (secrets.compare_digest(event.applicationId.encode(), expected_app.encode())
            and secrets.compare_digest(event.password.encode(), expected_password.encode()))


def subscriber_record(session, Record, subscriber):
    """Read canonical and pre-audit phone keys without deleting teammate data."""
    phone = normalize_address(subscriber)
    forms = [subscriber]
    if phone:
        forms = ['tel:' + phone.removeprefix('+'), 'tel:' + phone, phone, phone.removeprefix('+')]
    keys = [hashlib.sha256((OWNER + '\0' + value).encode()).hexdigest()[:24] for value in forms]
    rows = session.exec(select(Record).where(
        Record.id.in_(keys), Record.owner == OWNER, Record.kind == KIND)).all()
    return max(rows, key=lambda row: parse_timestamp(json.loads(row.payload).get('last_event_timestamp'))
               or datetime.min, default=None)


def apply_event(engine, Record, event, timestamp):
    """Idempotently mirror one notification. Never calls AppLink."""
    phone = normalize_address(event.subscriberId.strip())
    subscriber = 'tel:' + phone.removeprefix('+') if phone else event.subscriberId.strip()
    key = hashlib.sha256((OWNER + '\0' + subscriber).encode()).hexdigest()[:24]
    for attempt in range(4):
        with lock, Session(engine) as session:
            row = subscriber_record(session, Record, subscriber)
            target_key = row.id if row else key
            if row and (row.owner != OWNER or row.kind != KIND):
                return
            data = json.loads(row.payload) if row else dict(subscriber_id=subscriber, events=[])
            events = list(data.get('events', []))
            if any(item.get('status') == event.status and item.get('timestamp') == event.timeStamp
                   and item.get('frequency') == event.frequency for item in events):
                return
            events.append(dict(status=event.status, timestamp=event.timeStamp,
                               frequency=event.frequency, received_at=now()))
            data['events'] = events[-MAX_EVENTS:]
            # Keep the newest observed state; a late/out-of-order event is recorded
            # but cannot regress the current status.
            latest = parse_timestamp(data.get('last_event_timestamp', ''))
            # On equal timestamps prefer unsubscription; a replay cannot reactivate.
            if latest is None or timestamp > latest or (timestamp == latest and event.status == 'UNREGISTERED'):
                data.update(subscription_status=event.status, frequency=event.frequency,
                            last_event_timestamp=event.timeStamp, last_event_at=now())
            data.update(subscriber_id=subscriber, provider='applink', updated=now())
            if row:
                changed = session.execute(update(Record).where(
                    Record.id == target_key, Record.payload == row.payload
                ).values(payload=json.dumps(data)))
                if changed.rowcount != 1:
                    session.rollback()
                    continue
            else:
                session.add(Record(id=key, owner=OWNER, kind=KIND, payload=json.dumps(data)))
            try:
                session.commit()
                return
            except IntegrityError:
                session.rollback()
    raise HTTPException(503, 'Subscription state is busy. Retry this notification.')


def install_subscription_webhook(app, engine, Record):
    @app.post('/api/v1/applink/webhooks/subscription')
    async def subscription_webhook(request: Request):
        try:
            raw = await request.json()
        except Exception:
            return ack()
        if not isinstance(raw, dict):
            return ack()
        try:
            event = SubscriptionEvent.model_validate(raw)
        except ValidationError:
            return ack()
        if event.status not in STATES:
            return ack()
        timestamp = parse_timestamp(event.timeStamp)
        if timestamp is None or not authorized(event, request):
            return ack()
        # Persist before acknowledging a valid event; never silently lose it on
        # restart. The raw body (including password) is never stored or logged.
        from starlette.concurrency import run_in_threadpool
        await run_in_threadpool(apply_event, engine, Record, event, timestamp)
        return ack()
