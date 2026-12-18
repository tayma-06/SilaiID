"""Local preferences are separate from operator-observed subscription state.

Bindings are provisioned by a trusted operator after independent phone ownership
verification. No public endpoint can create one, and preferences activate nothing.
"""
import hashlib
import json

from fastapi import HTTPException
from pydantic import BaseModel, StrictBool
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select
from typing import Literal

from .applink import ACTIVE_SUBSCRIPTION_STATES, get_subscription_manager
from .tailoring_api import now

BINDING = 'subscription_binding'
PREFERENCES = 'subscription_preferences'


def preference_key(owner):
    return hashlib.sha256(('subscription_preferences\0' + owner).encode()).hexdigest()


def binding_for(session, Record, owner):
    rows = session.exec(select(Record).where(Record.owner == owner, Record.kind == BINDING)).all()
    if len(rows) != 1:
        return None
    data = json.loads(rows[0].payload)
    return data if data.get('verified_at') and data.get('evidence') else None


def mirror_for(session, Record, phone):
    from .subscription_webhook import subscriber_record
    row = subscriber_record(session, Record, phone)
    return json.loads(row.payload) if row else None


def preferences_for(session, Record, owner):
    row = session.get(Record, preference_key(owner))
    return json.loads(row.payload) if row and row.owner == owner and row.kind == PREFERENCES else dict(
        fashion_notifications=False, tailoring_updates=False, consent=False, frequency='monthly')


class Preferences(BaseModel):
    fashion_notifications: StrictBool
    tailoring_updates: StrictBool
    consent: StrictBool
    frequency: Literal['daily', 'weekly', 'monthly', 'yearly'] = 'monthly'


def install_preference_routes(app, Owner, engine, Record):
    def view(session, owner):
        prefs = preferences_for(session, Record, owner)
        binding = binding_for(session, Record, owner)
        mirror = mirror_for(session, Record, binding['phone']) if binding else None
        operator_status = mirror.get('subscription_status') if mirror else None
        lifecycle = get_subscription_manager().status()
        can_manage = lifecycle['can_manage'] and bool(binding)
        return dict(preferences=prefs, phone_verified=bool(binding),
                    phone_suffix=binding['phone'][-4:] if binding else None,
                    operator_status=operator_status,
                    operator_updated_at=mirror.get('last_event_at') if mirror else None,
                    activation_available=can_manage and operator_status not in ACTIVE_SUBSCRIPTION_STATES,
                    unsubscribe_available=can_manage and operator_status in ACTIVE_SUBSCRIPTION_STATES,
                    lifecycle_enabled=lifecycle['enabled'],
                    reason=('Operator activation and cancellation are available for this verified subscriber. AppLink performs recurring charging.'
                            if can_manage else
                            'Preferences are saved locally. Operator activation and cancellation require verified subscriber ownership and configured AppLink credentials.'))

    @app.get('/api/v1/applink/subscription/preferences')
    def get_preferences(owner: Owner):
        with Session(engine) as session:
            return view(session, owner)

    @app.put('/api/v1/applink/subscription/preferences')
    def set_preferences(body: Preferences, owner: Owner):
        if (body.fashion_notifications or body.tailoring_updates) and not body.consent:
            raise HTTPException(422, 'Explicit preference consent is required.')
        with Session(engine) as session:
            key = preference_key(owner)
            row = session.get(Record, key)
            if row and (row.owner != owner or row.kind != PREFERENCES):
                raise HTTPException(409, 'Preference reference conflict.')
            data = body.model_dump()
            data.update(updated_at=now())
            if row:
                changed = session.execute(update(Record).where(
                    Record.id == key, Record.payload == row.payload
                ).values(payload=json.dumps(data)))
                if changed.rowcount != 1:
                    raise HTTPException(409, 'Preferences changed. Refresh before saving.')
            else:
                session.add(Record(id=key, owner=owner, kind=PREFERENCES, payload=json.dumps(data)))
            try:
                session.commit()
            except IntegrityError:
                session.rollback()
                raise HTTPException(409, 'Preferences changed. Refresh before saving.')
            return view(session, owner)
