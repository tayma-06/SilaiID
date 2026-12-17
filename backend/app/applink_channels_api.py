"""AppLink CaaS payments for tailoring briefs and the tailor-facing USSD menu.

Both are opt-in (APPLINK_CAAS_ENABLED / APPLINK_USSD_ENABLED) and reuse the
callback gate and tailor-action rules of the SMS flow. Nothing is retried
automatically: an ambiguous gateway outcome is stored as `unknown`.
"""
import json
import os
from decimal import Decimal, InvalidOperation
from typing import Literal

from fastapi import Depends, HTTPException, Request
from pydantic import BaseModel, Field, StrictBool
from sqlmodel import Session, select
from sqlalchemy import update

from .applink import PHONE, ChargeResult, callback_allowed, get_caas_provider
from .tailoring_api import lock, now

MAX_CHARGE_ATTEMPTS = 3
MAX_OTP_ATTEMPTS = 3


class PaymentStart(BaseModel):
    phone: str = Field(pattern='^' + PHONE + '$')
    consent: StrictBool
    amount: str = Field(pattern=r'^\d{1,3}\.\d{2}$')


class PaymentVerify(BaseModel):
    otp: str = Field(pattern=r'^\d{4,8}$')


class ChargeNotice(BaseModel):
    externalTrxId: str = Field(min_length=1, max_length=64)
    statusCode: str = Field(pattern=r'^[SPE]\d{4}$')
    statusDetail: str | None = Field(default=None, max_length=300)
    internalTrxId: str | None = Field(default=None, max_length=128)
    paidAmount: str | None = Field(default=None, max_length=20)
    timeStamp: str | None = Field(default=None, max_length=40)


class UssdIncoming(BaseModel):
    version: str = Field(max_length=10)
    applicationId: str = Field(max_length=80)
    message: str = Field(default='', max_length=182)
    requestId: str = Field(max_length=128)
    sessionId: str = Field(min_length=1, max_length=128)
    ussdOperation: Literal['mo-init', 'mo-cont', 'mt-init', 'mt-cont', 'mt-fin']
    sourceAddress: str = Field(max_length=40)
    vlrAddress: str | None = Field(default=None, max_length=40)
    encoding: str | None = Field(default=None, max_length=10)


def external_id(request_id, attempt):
    # Persisted before the debit; unguessable and independent of public order IDs.
    import secrets
    return str(secrets.randbits(128))


def install_channel_routes(app, Owner, get, engine, Record):
    def load(session, owner, id):
        row = session.get(Record, id)
        if not row or row.owner != owner or row.kind != 'tailoring_request':
            raise HTTPException(404, 'Record not found')
        return row, json.loads(row.payload)

    def save(session, row, data):
        # Claim transitions in the database, not just the process-local lock.
        changed = session.execute(update(Record).where(
            Record.id == row.id, Record.payload == row.payload
        ).values(payload=json.dumps(data)))
        session.commit()
        if changed.rowcount != 1:
            raise HTTPException(409, 'Payment state changed. Refresh before continuing.')
        return {key: value for key, value in dict(id=row.id, **data).items() if key != 'owner'}

    # ---- CaaS: customer pays for the brief from mobile balance (OTP-confirmed) ----

    @app.post('/api/v1/tailoring-requests/{id}/payment')
    def start_payment(id: str, body: PaymentStart, owner: Owner, caas=Depends(get_caas_provider)):
        if os.getenv('APPLINK_CAAS_BRIEF_ENABLED') != 'true':
            raise HTTPException(409, 'Legacy brief payments are disabled. Premium AI billing is not provisioned.')
        if not body.consent:
            raise HTTPException(422, 'Explicit charging consent is required.')
        status = caas.status()
        if not status['enabled']:
            raise HTTPException(409, 'Mobile balance payments are not enabled.')
        if body.amount != status['price']:
            raise HTTPException(409, 'Approve the current price before paying.')
        if not caas.can_charge(body.phone):
            raise HTTPException(409, 'Charging is unconfigured or this number is not approved for test charges. Nothing was charged.')
        with lock, Session(engine) as session:
            row, data = load(session, owner, id)
            if data['status'] != 'awaiting_approval':
                raise HTTPException(409, 'This request was already sent.')
            payment = data.get('payment') or {}
            if payment.get('status') in ('starting', 'otp_sent', 'verifying', 'paid', 'unknown', 'failed'):
                return save(session, row, data)  # never start a second charge
            attempt = payment.get('attempt', 0) + 1
            if attempt > MAX_CHARGE_ATTEMPTS:
                raise HTTPException(409, 'Too many payment attempts for this request.')
            data['payment'] = dict(status='starting', payer=body.phone, amount=body.amount, currency='BDT',
                                   attempt=attempt, external_id=external_id(id, attempt), started=now(),
                                   otp_attempts=0)
            save(session, row, data)
        try:
            result = caas.debit(body.phone, data['payment']['external_id'], body.amount)
        except PermissionError:
            result = ChargeResult('rejected')  # configuration changed mid-flight; nothing was sent
        except Exception:
            result = ChargeResult('unknown')
        with lock, Session(engine) as session:
            row, data = load(session, owner, id)
            if data['payment'].get('notification') or data['payment']['status'] == 'paid':
                return save(session, row, data)
            data['payment'].update(status=result.status, code=result.code, reference_no=result.reference,
                                   internal_id=result.internal_id, updated=now())
            if result.status == 'paid':
                data['payment']['paid_at'] = now()
            return save(session, row, data)

    @app.post('/api/v1/tailoring-requests/{id}/payment/verify')
    def verify_payment(id: str, body: PaymentVerify, owner: Owner, caas=Depends(get_caas_provider)):
        with lock, Session(engine) as session:
            row, data = load(session, owner, id)
            payment = data.get('payment') or {}
            if payment.get('status') != 'otp_sent' or not payment.get('reference_no'):
                raise HTTPException(409, 'No payment is waiting for a code.')
            payment['status'] = 'verifying'
            save(session, row, data)
        # The OTP is passed straight to AppLink and never stored.
        try:
            result = caas.verify(payment['payer'], payment['reference_no'], body.otp)
        except PermissionError:
            result = ChargeResult('unknown')  # the debit may already be pending at the gateway
        except Exception:
            result = ChargeResult('unknown')
        with lock, Session(engine) as session:
            row, data = load(session, owner, id)
            payment = data['payment']
            if payment.get('notification') or payment['status'] == 'paid':
                return save(session, row, data)
            if result.status == 'paid':
                payment.update(status='paid', code=result.code, paid_at=now())
            elif result.status == 'rejected':
                payment['otp_attempts'] = payment.get('otp_attempts', 0) + 1
                payment.update(code=result.code,
                               status='failed' if payment['otp_attempts'] >= MAX_OTP_ATTEMPTS else 'otp_sent')
            else:
                payment.update(status='unknown', code=result.code)
            payment['updated'] = now()
            return save(session, row, data)

    @app.post('/api/v1/applink/caas/notify')
    def charge_notice(body: ChargeNotice, request: Request):
        callback_allowed(request)
        with lock, Session(engine) as session:
            rows = session.exec(select(Record).where(Record.kind == 'tailoring_request')).all()
            matches = [r for r in rows if (json.loads(r.payload).get('payment') or {}).get('external_id') == body.externalTrxId]
            if len(matches) != 1:
                raise HTTPException(409, 'Unknown charge reference.')
            row = matches[0]; data = json.loads(row.payload); payment = data['payment']
            if payment.get('internal_id') and body.internalTrxId != payment['internal_id']:
                raise HTTPException(409, 'Charge transaction does not match.')
            if body.statusCode == 'S1000':
                try:
                    amount = Decimal(body.paidAmount or '')
                    if not amount.is_finite() or amount != Decimal(payment['amount']):
                        raise ValueError()
                except (InvalidOperation, ValueError):
                    raise HTTPException(409, 'Paid amount does not match the approved charge.')
            previous = payment.get('notification') or {}
            if (previous.get('code'), previous.get('paid_amount'), previous.get('internal_id')) == (
                    body.statusCode, body.paidAmount, body.internalTrxId):
                return dict(statusCode='S1000', statusDetail='Success.')
            payment['notification'] = dict(code=body.statusCode, paid_amount=body.paidAmount,
                                           internal_id=body.internalTrxId, received=now())
            if body.internalTrxId:
                payment['internal_id'] = body.internalTrxId
            if body.statusCode == 'S1000' and payment['status'] != 'paid':
                payment.update(status='paid', paid_at=now())
            elif body.statusCode.startswith('E') and payment['status'] != 'paid':
                payment['status'] = 'failed'  # reconcile an initiated charge before any new debit
            save(session, row, data)
        return dict(statusCode='S1000', statusDetail='Success.')

    from .ussd import install_ussd_routes
    install_ussd_routes(app, engine, Record, UssdIncoming)
