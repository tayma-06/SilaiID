"""Explicit AppLink subscription lifecycle: activate, cancel and charging records."""
import hashlib
import json
from threading import RLock

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field, StrictBool
from sqlalchemy import update
from sqlmodel import Session, select

from .applink import ACTIVE_SUBSCRIPTION_STATES, get_subscription_manager
from .subscription_preferences import binding_for, mirror_for, preferences_for
from .tailoring_api import now

lock = RLock()
KIND = 'subscription_lifecycle'


class LifecycleRequest(BaseModel):
    consent: StrictBool
    request_id: str = Field(min_length=8, max_length=100, pattern=r'^[A-Za-z0-9_-]+$')


def recover_interrupted_changes(engine, Record):
    with Session(engine) as session:
        for row in session.exec(select(Record).where(Record.kind == KIND)).all():
            data = json.loads(row.payload)
            if data.get('status') == 'sending':
                data.update(status='unknown', interrupted=True)
                row.payload = json.dumps(data)
                session.add(row)
        session.commit()


def install_subscription_lifecycle(app, Owner, engine, Record):
    @app.get('/api/v1/applink/subscription/lifecycle')
    def lifecycle_status(owner: Owner, manager=Depends(get_subscription_manager)):
        return manager.status()

    def change(action, body, owner, manager):
        if not body.consent:
            raise HTTPException(422, 'Explicit consent is required for a subscription change.')
        if not manager.status()['can_manage']:
            raise HTTPException(409, 'Subscription lifecycle is disabled or unconfigured. No request was sent.')
        with lock, Session(engine) as session:
            binding = binding_for(session, Record, owner)
            if not binding:
                raise HTTPException(403, 'A verified subscriber binding is required.')
            phone = binding['phone']
            prefs = preferences_for(session, Record, owner)
            mirror = mirror_for(session, Record, phone)
            current = mirror.get('subscription_status') if mirror else None
            if action == 'activate':
                if not (prefs['consent'] and (prefs['fashion_notifications'] or prefs['tailoring_updates'])):
                    raise HTTPException(409, 'Save and approve notification preferences before activation.')
                if current in ACTIVE_SUBSCRIPTION_STATES:
                    raise HTTPException(409, 'This subscriber is already registered.')
            elif current in (None, 'INITIAL', 'UNREGISTERED'):
                raise HTTPException(409, 'There is no active operator subscription to cancel.')
            key = hashlib.sha256((owner + '\0' + action + '\0' + body.request_id).encode()).hexdigest()[:24]
            existing = session.get(Record, key)
            if existing:
                if existing.owner != owner or existing.kind != KIND:
                    raise HTTPException(409, 'Idempotency key belongs to another operation.')
                previous = json.loads(existing.payload)
                if (previous['phone'], previous['action']) != (phone, action):
                    raise HTTPException(409, 'Idempotency key was already used for different details.')
                return dict(id=key, **previous)
            data = dict(phone=phone, action=action, consent=True, status='sending',
                        request_id=body.request_id, created=now())
            session.add(Record(id=key, owner=owner, kind=KIND, payload=json.dumps(data)))
            try:
                session.commit()
            except Exception:
                session.rollback()
                existing = session.get(Record, key)
                if not existing:
                    raise
                if existing.owner != owner or existing.kind != KIND:
                    raise HTTPException(409, 'Idempotency key belongs to another operation.')
                previous = json.loads(existing.payload)
                if (previous['phone'], previous['action']) != (phone, action):
                    raise HTTPException(409, 'Idempotency key conflict.')
                return dict(id=key, **previous)
        try:
            result = manager.change(phone, action)
        except Exception:
            result = None
        data.update(status=result.status if result else 'unknown',
                    provider_code=result.code if result else None,
                    subscription_status=result.subscription_status if result else None,
                    attempted_at=now())
        with Session(engine) as session:
            row = session.get(Record, key)
            if row and row.owner == owner and row.kind == KIND:
                session.execute(update(Record).where(Record.id == key, Record.payload == row.payload)
                                .values(payload=json.dumps(data)))
                session.commit()
        return dict(id=key, **data)

    @app.post('/api/v1/applink/subscription/activate')
    def activate(body: LifecycleRequest, owner: Owner, manager=Depends(get_subscription_manager)):
        return change('activate', body, owner, manager)

    @app.post('/api/v1/applink/subscription/cancel')
    def cancel(body: LifecycleRequest, owner: Owner, manager=Depends(get_subscription_manager)):
        return change('cancel', body, owner, manager)

    @app.get('/api/v1/applink/subscription/charging-info')
    def charging_info(owner: Owner, manager=Depends(get_subscription_manager)):
        with Session(engine) as session:
            binding = binding_for(session, Record, owner)
            if not binding:
                raise HTTPException(403, 'A verified subscriber binding is required.')
        result = manager.charging_info([binding['phone']])
        return dict(status=result.status, code=result.code, subscribers=list(result.subscribers))

    @app.get('/api/v1/applink/subscription/base-size')
    def base_size(owner: Owner, manager=Depends(get_subscription_manager)):
        return manager.base_size()

    recover_interrupted_changes(engine, Record)
