"""Inbound AppLink Subscriber Notification callback.

AppLink POSTs here (the "Subscription Notification URL" in the portal) whenever
a subscription is created or removed, including changes we did not initiate.
This endpoint only mirrors the reported state. It never calls /subscription/send,
so it cannot register, activate, charge or bill a subscriber.

Contract: https://github.com/hSenidMobileCPaaS/Applink-as-a-skill (references/07-callbacks.md, 04-subscription.md).
AppLink signs nothing, so we validate applicationId and the shared password in
the body in constant time, plus an optional source-IP allowlist. Every payload,
including invalid ones, is acknowledged with S1000 and then discarded, as the
callback contract requires.
"""
import hashlib
import ipaddress
import json
import os
import secrets
from datetime import datetime, timezone
from threading import RLock
from typing import Literal

from fastapi import BackgroundTasks, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, ValidationError
from sqlmodel import Session

from .applink import configured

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


def apply_event(engine, Record, event, timestamp):
    """Idempotently mirror one notification. Never calls AppLink."""
    subscriber = event.subscriberId.strip()
    key = hashlib.sha256((OWNER + '\0' + subscriber).encode()).hexdigest()[:24]
    with lock, Session(engine) as session:
        row = session.get(Record, key)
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
        if latest is None or timestamp >= latest:
            data.update(subscription_status=event.status, frequency=event.frequency,
                        last_event_timestamp=event.timeStamp, last_event_at=now())
        data.update(subscriber_id=subscriber, provider='applink', updated=now())
        if row:
            row.payload = json.dumps(data)
            session.add(row)
        else:
            session.add(Record(id=key, owner=OWNER, kind=KIND, payload=json.dumps(data)))
        try:
            session.commit()
        except Exception:
            # A concurrent duplicate already wrote the record; dropping a
            # duplicate is safe and AppLink may redeliver.
            session.rollback()


def install_subscription_webhook(app, engine, Record):
    @app.post('/api/v1/applink/webhooks/subscription')
    async def subscription_webhook(request: Request, background: BackgroundTasks):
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
        # Acknowledge first, persist out of band. The raw body (which includes
        # the password) is never logged or stored.
        background.add_task(apply_event, engine, Record, event, timestamp)
        return ack()
