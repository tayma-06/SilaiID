"""Explicit, consented customer status SMS. One send attempt per order phase."""
import hashlib
import json

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field, StrictBool
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from .applink import PHONE, get_sms_provider
from .tailoring_api import now

KIND = 'tailoring_update_sms'


class UpdateApproval(BaseModel):
    phone: str = Field(pattern='^' + PHONE + '$')
    consent: StrictBool
    approved: StrictBool
    message: str = Field(max_length=160)


def install_customer_updates(app, Owner, get, engine, Record):
    def preview(record):
        phase = record.get('fulfilment') or record.get('tailor_response')
        text = {'accepted': 'accepted by your tailor', 'declined': 'declined by your tailor',
                'sewing': 'being sewn', 'ready': 'ready for pickup'}.get(phase)
        if not text:
            return None
        return dict(phase=phase, message=f"silaiD request {record['reference']}: {text}.")

    @app.get('/api/v1/tailoring-requests/{id}/customer-updates')
    def updates(id: str, owner: Owner):
        record = get(owner, 'tailoring_request', id)
        with Session(engine) as session:
            rows = session.exec(select(Record).where(Record.kind == KIND, Record.owner == owner)).all()
            history = [dict(id=row.id, **json.loads(row.payload)) for row in rows
                       if json.loads(row.payload).get('tailoring_request_id') == id]
        return dict(preview=preview(record), history=history)

    @app.post('/api/v1/tailoring-requests/{id}/customer-updates/send')
    def send(id: str, body: UpdateApproval, owner: Owner, provider=Depends(get_sms_provider)):
        record = get(owner, 'tailoring_request', id)
        current = preview(record)
        if not body.consent or not body.approved:
            raise HTTPException(422, 'Approve the customer recipient and exact status SMS.')
        if not current or body.message != current['message']:
            raise HTTPException(409, 'Order status changed. Review the current preview.')
        if not provider.can_send_to(body.phone):
            raise HTTPException(409, 'Customer SMS is disabled or recipient is not allowlisted.')
        key = hashlib.sha256(('customer_update\0' + id + '\0' + current['phase']).encode()).hexdigest()
        data = dict(tailoring_request_id=id, phase=current['phase'], message=body.message,
                    phone=body.phone, consent=True, approved_at=now(), status='sending', delivery_events=[])
        with Session(engine) as session:
            old = session.get(Record, key)
            if old:
                previous = json.loads(old.payload)
                if old.owner != owner or old.kind != KIND or previous['phone'] != body.phone:
                    raise HTTPException(409, 'This order status already has a different SMS recipient.')
                return dict(id=key, **previous)
            session.add(Record(id=key, owner=owner, kind=KIND, payload=json.dumps(data)))
            try:
                session.commit()
            except IntegrityError:
                session.rollback()
                raise HTTPException(409, 'Status SMS already claimed. Refresh before continuing.')
        try:
            result = provider.send(body.phone, body.message)
            data.update(status=result.status, provider_code=result.code,
                        provider_request_id=result.request_id, provider_message_id=result.message_id)
        except Exception:
            data.update(status='unknown')
        data['attempted_at'] = now()
        with Session(engine) as session:
            row = session.get(Record, key)
            session.execute(update(Record).where(Record.id == key, Record.payload == row.payload)
                            .values(payload=json.dumps(data)))
            session.commit()
        return dict(id=key, **data)

    # Claims left by a crash remain non-retryable and explicitly uncertain.
    with Session(engine) as session:
        for row in session.exec(select(Record).where(Record.kind == KIND)).all():
            data = json.loads(row.payload)
            if data['status'] == 'sending':
                data.update(status='unknown', interrupted=True)
                session.execute(update(Record).where(Record.id == row.id, Record.payload == row.payload)
                                .values(payload=json.dumps(data)))
        session.commit()
