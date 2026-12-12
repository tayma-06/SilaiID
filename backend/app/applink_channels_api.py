"""AppLink CaaS payments for tailoring briefs and the tailor-facing USSD menu.

Both are opt-in (APPLINK_CAAS_ENABLED / APPLINK_USSD_ENABLED) and reuse the
callback gate and tailor-action rules of the SMS flow. Nothing is retried
automatically: an ambiguous gateway outcome is stored as `unknown`.
"""
import hashlib
import json
import os
import secrets
import time
from decimal import Decimal, InvalidOperation
from threading import RLock
from typing import Literal

from fastapi import Depends, HTTPException, Request
from pydantic import BaseModel, Field, StrictBool
from sqlmodel import Session, select
from sqlalchemy import update

from .applink import (PHONE, ChargeResult, callback_allowed, configured, get_caas_provider, get_ussd_provider,
                      normalize_address)
from .tailoring_api import apply_tailor_action, lock, now

MAX_CHARGE_ATTEMPTS = 3
MAX_OTP_ATTEMPTS = 3
USSD_TTL_SECONDS = 180
USSD_MAX_SESSIONS = 1000


class PaymentStart(BaseModel):
    phone: str = Field(pattern='^' + PHONE + '$')
    consent: StrictBool
    amount: str = Field(pattern=r'^\d{1,3}\.\d{2}$')


class PaymentVerify(BaseModel):
    otp: str = Field(pattern=r'^\d{4,8}$')


class ChargeNotice(BaseModel):
    externalTrxId: str = Field(min_length=1, max_length=64)
    statusCode: str = Field(min_length=1, max_length=10)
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
    # Numeric, deterministic per attempt: maps gateway notifications back to a request.
    return str(int(hashlib.sha256(f'{request_id}:{attempt}'.encode()).hexdigest()[:13], 16))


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
            if payment.get('status') in ('starting', 'otp_sent', 'verifying', 'paid', 'unknown'):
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
            if body.internalTrxId and payment.get('internal_id') and body.internalTrxId != payment['internal_id']:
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
            if body.statusCode == 'S1000' and payment['status'] != 'paid':
                payment.update(status='paid', paid_at=now())
            elif body.statusCode.startswith('E') and payment['status'] != 'paid':
                payment['status'] = 'rejected'
            save(session, row, data)
        return dict(statusCode='S1000', statusDetail='Success.')

    # ---- USSD: tailors manage orders from any phone, no smartphone or app ----

    sessions, sessions_lock = {}, RLock()

    def open_orders(session, phone):
        orders = []
        for row in session.exec(select(Record).where(Record.kind == 'tailoring_request')).all():
            data = json.loads(row.payload)
            if (data.get('phone') == phone and data.get('provider_message_id')
                    and data.get('tailor_response') != 'declined' and not data.get('fulfilment')):
                design = session.get(Record, data['design_id'])
                try:
                    snapshot = json.loads(design.payload)['versions'][data['version'] - 1]
                except (AttributeError, IndexError, KeyError, TypeError, ValueError):
                    snapshot = {}
                orders.append(dict(id=row.id, created=data['created'], ref=data['reference'][-6:],
                                   state='accepted' if data.get('tailor_response') else 'new',
                                   summary=', '.join(str(snapshot.get(k, '')) for k in
                                                     ['garment', 'neckline', 'sleeves', 'silhouette'] if snapshot.get(k))))
        return sorted(orders, key=lambda o: o['created'], reverse=True)[:5]

    def list_menu(orders, note=''):
        lines = [note + 'silaiD orders'] + [f"{n} #{o['ref']} {o['summary'].split(',')[0]} ({o['state']})"
                                            for n, o in enumerate(orders, 1)] + ['0 Exit']
        return '\n'.join(lines)

    def respond(state):
        """Returns (message, final) for the current session state and input."""
        with Session(engine) as session:
            if state['step'] == 'start':
                orders = open_orders(session, state['phone'])
                if not orders:
                    return 'silaiD: no open orders for this number.', True
                state.update(step='list', orders=orders)
                return list_menu(orders), False
            choice = state['input']
            if state['step'] == 'list':
                if choice == '0':
                    return 'silaiD: goodbye.', True
                if choice.isdigit() and 1 <= int(choice) <= len(state['orders']):
                    order = state['orders'][int(choice) - 1]
                    state.update(step='order', selected=order)
                    return f"#{order['ref']} {order['summary']}\n1 Accept\n2 Decline\n3 Mark ready\n0 Back", False
                return list_menu(state['orders'], 'Invalid choice. '), False
            if choice == '0':
                state['step'] = 'list'
                return list_menu(state['orders']), False
            action = {'1': 'ACCEPT', '2': 'DECLINE', '3': 'READY'}.get(choice)
            order = state['selected']
            if not action:
                return f"#{order['ref']}\n1 Accept\n2 Decline\n3 Mark ready\n0 Back", False
        with lock, Session(engine) as session:
            row = session.get(Record, order['id'])
            data = json.loads(row.payload)
            if data.get('phone') != state['phone']:
                return 'silaiD: order not found.', True
            try:
                apply_tailor_action(data, action, 'ussd')
            except ValueError as error:
                return f"#{order['ref']}: {error}", True
            row.payload = json.dumps(data); session.add(row); session.commit()
        done = {'ACCEPT': 'accepted', 'DECLINE': 'declined', 'READY': 'marked ready'}[action]
        return f"silaiD: order #{order['ref']} {done}. Thank you.", True

    @app.post('/api/v1/applink/ussd/receive')
    def ussd_receive(body: UssdIncoming, request: Request, ussd=Depends(get_ussd_provider)):
        callback_allowed(request)
        if os.getenv('APPLINK_USSD_ENABLED') != 'true':
            raise HTTPException(409, 'USSD is not provisioned/enabled.')
        expected = configured('APPLINK_APP_ID', 'APPLINK_APPLICATION_ID')
        if not expected or not secrets.compare_digest(body.applicationId.encode(), expected.encode()):
            raise HTTPException(403, 'Application mismatch.')
        phone = normalize_address(body.sourceAddress.replace(' ', ''))
        if not phone:
            raise HTTPException(422, 'Unsupported subscriber address.')
        clock = time.monotonic()
        with sessions_lock:
            for sid in [s for s, v in sessions.items() if v['expires'] < clock]:
                del sessions[sid]
            state = sessions.get(body.sessionId)
            if body.ussdOperation == 'mo-init' or not state or state['phone'] != phone:
                if len(sessions) >= USSD_MAX_SESSIONS:
                    raise HTTPException(503, 'USSD is busy. Try again shortly.')
                state = dict(step='start', phone=phone)
            state.update(input=body.message.strip(), expires=clock + USSD_TTL_SECONDS)
            sessions[body.sessionId] = state
        message, final = respond(state)
        with sessions_lock:
            if final:
                sessions.pop(body.sessionId, None)
        try:
            code = ussd.send(body.sessionId, phone, message, final)
        except PermissionError:
            code = None
        if code != 'S1000':
            print(f'AppLink USSD reply not accepted for session {body.sessionId[:12]}', flush=True)
        return dict(statusCode='S1000', statusDetail='Success.')
