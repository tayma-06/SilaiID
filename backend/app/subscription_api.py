"""Outbound AppLink subscription-status notifications.

Reports an existing subscription state to AppLink's /subscription/notify API.
It never calls /subscription/send, so it cannot register, activate or bill a
subscriber. Notifications are opt-in, consent-gated and never automatic.
"""
import hashlib
import json
from datetime import datetime, timezone
from threading import RLock
from typing import Literal

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field, StrictBool
from sqlmodel import Session, select

from .applink import PHONE, SubscriptionResult, get_subscription_manager, get_subscription_notifier
from .subscription_preferences import (binding_for, mirror_for, preferences_for,
                                       install_preference_routes)

lock = RLock()
KIND = 'subscription_notification'


def now():
    return datetime.now(timezone.utc).isoformat()


def recover_interrupted_notifications(engine, Record):
    """A crash after the claim may have reached AppLink; keep it uncertain."""
    with Session(engine) as session:
        for row in session.exec(select(Record).where(Record.kind == KIND)).all():
            data = json.loads(row.payload)
            if data.get('status') == 'sending':
                data.update(status='unknown', interrupted=True)
                row.payload = json.dumps(data)
                session.add(row)
        session.commit()


class SubscriptionNotify(BaseModel):
    phone: str = Field(pattern='^' + PHONE + '$')
    consent: StrictBool
    status: Literal['REGISTERED', 'UNREGISTERED']
    frequency: Literal['daily', 'weekly', 'monthly', 'yearly'] = 'monthly'
    request_id: str = Field(min_length=8, max_length=100, pattern=r'^[A-Za-z0-9_-]+$')


def install_subscription_routes(app, Owner, put, engine, Record):
    install_preference_routes(app, Owner, engine, Record)
    @app.get('/api/v1/applink/subscription/status')
    def status(owner: Owner, notifier=Depends(get_subscription_notifier),
               manager=Depends(get_subscription_manager)):
        return dict(**notifier.status(), lifecycle=manager.status())

    @app.post('/api/v1/applink/subscription/notify')
    def notify(body: SubscriptionNotify, owner: Owner, notifier=Depends(get_subscription_notifier)):
        if not body.consent:
            raise HTTPException(422, 'Explicit consent is required to report subscription status.')
        if not notifier.status()['can_notify']:
            raise HTTPException(409, 'Subscription notifications are disabled or unconfigured. No notification was sent.')
        # Deterministic owner-scoped key gives DB-enforced idempotency. The
        # reported status is an observation; this route never activates anything.
        key = hashlib.sha256((owner + '\0' + body.request_id).encode()).hexdigest()[:24]
        details = (body.phone, body.status, body.frequency)
        with lock, Session(engine) as session:
            binding = binding_for(session, Record, owner)
            if not binding or binding['phone'] != body.phone:
                raise HTTPException(403, 'A verified subscriber binding is required.')
            mirror = mirror_for(session, Record, body.phone)
            if not mirror or mirror.get('subscription_status') != body.status or mirror.get('frequency') != body.frequency:
                raise HTTPException(409, 'Only the operator-observed subscription state may be reported.')
            prefs = preferences_for(session, Record, owner)
            if body.status == 'REGISTERED' and not (prefs['consent'] and (
                    prefs['fashion_notifications'] or prefs['tailoring_updates'])):
                raise HTTPException(409, 'Local notification preferences have not been approved.')
            existing = session.get(Record, key)
            if existing:
                if existing.owner != owner or existing.kind != KIND:
                    raise HTTPException(409, 'Idempotency key belongs to another operation.')
                previous = json.loads(existing.payload)
                if (previous['phone'], previous['subscription_status'], previous['frequency']) != details:
                    raise HTTPException(409, 'Idempotency key was already used for different details.')
                return dict(id=key, **previous)
            data = dict(phone=body.phone, consent=True, subscription_status=body.status,
                        frequency=body.frequency, request_id=body.request_id, provider='applink',
                        status='sending', created=now())
            session.add(Record(id=key, owner=owner, kind=KIND, payload=json.dumps(data)))
            try:
                session.commit()
            except Exception:
                session.rollback()
                # A concurrent identical create may have won the primary key.
                existing = session.get(Record, key)
                if not existing:
                    raise
                if existing.owner != owner or existing.kind != KIND:
                    raise HTTPException(409, 'Idempotency key belongs to another operation.')
                previous = json.loads(existing.payload)
                if (previous['phone'], previous['subscription_status'], previous['frequency']) != details:
                    raise HTTPException(409, 'Idempotency key conflict.')
                return dict(id=key, **previous)
        try:
            result = notifier.notify(body.phone, body.status, body.frequency)
        except Exception:
            # Unexpected adapter errors must not trigger an automatic retry.
            result = SubscriptionResult('unknown')
        data.update(status=result.status, provider_code=result.code, attempted_at=now())
        return put(owner, KIND, data, key)

    # A crash after a claim could have occurred after AppLink accepted the
    # notification. Preserve uncertainty instead of silently resending.
    recover_interrupted_notifications(engine, Record)
