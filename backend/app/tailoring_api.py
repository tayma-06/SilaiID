"""Approved tailoring requests and opt-in AppLink callbacks in the existing DB."""
import hashlib
import json
import os
import re
import secrets
from datetime import datetime, timezone
from threading import RLock
from typing import Literal

from fastapi import Depends, HTTPException, Request
from pydantic import BaseModel, Field, StrictBool
from sqlalchemy import update
from sqlmodel import Session, select

from .applink import (PHONE, MAX_SMS_PARTS, callback_allowed, configured, get_caas_provider, get_sms_provider,
                      normalize_address, sms_parts, unicode_enabled)
from .config import enabled as flag_enabled

lock = RLock()

# Bangla wording for the fixed design vocabulary; unknown values stay as entered.
BN = {'kameez': 'কামিজ', 'kurti': 'কুর্তি', 'straight': 'সোজা', 'a-line': 'এ-লাইন', 'flared': 'ঘেরওয়ালা',
      'round': 'গোল', 'v-neck': 'ভি', 'square': 'চারকোনা', 'boat': 'বোট', 'collar': 'কলার',
      'full': 'ফুল', 'three-quarter': 'থ্রি-কোয়ার্টার', 'short': 'ছোট', 'sleeveless': 'হাতাকাটা'}


def bn(value):
    return BN.get(str(value).strip().lower(), str(value))


def compose_message(language, reference, snapshot, prefix, inbound):
    """Approved garment summary + reference only: no name, measurements, image, notes or links."""
    if language == 'bn':
        reply = (f' গ্রহণ: {prefix}ACCEPT {reference} / বাতিল: {prefix}DECLINE {reference}' if inbound else '')
        full = (f"silaiD দর্জি অনুরোধ {reference}: {bn(snapshot['garment'])}, গলা {bn(snapshot['neckline'])}, "
                f"হাতা {bn(snapshot['sleeves'])}, {bn(snapshot['silhouette'])}।" + reply)
        return full if sms_parts(full) <= MAX_SMS_PARTS else f'silaiD দর্জি অনুরোধ {reference}।' + reply
    reply = f' Reply {prefix}ACCEPT {reference} or {prefix}DECLINE {reference}.' if inbound else ''
    full = (f"silaiD request {reference}: {snapshot['garment']}, {snapshot['neckline']}, "
            f"{snapshot['sleeves']}, {snapshot['silhouette']}." + reply)
    # English stays a single 160-character part; keep the reference and reply syntax.
    return full if len(full) <= 160 else f'silaiD request {reference}.' + reply


def now():
    return datetime.now(timezone.utc).isoformat()


def recover_interrupted_requests(engine, Record):
    """A claimed send may have reached the gateway before a process crash."""
    with Session(engine) as session:
        for row in session.exec(select(Record).where(Record.kind == 'tailoring_request')).all():
            data = json.loads(row.payload)
            changed = False
            if data['status'] == 'sending':
                data.update(status='unknown', interrupted=True); changed = True
            payment = data.get('payment') or {}
            # A crash mid-charge may have reached the gateway: never auto-retry it.
            if payment.get('status') in ('starting', 'verifying'):
                payment.update(status='unknown', interrupted=True); changed = True
            if changed:
                row.payload = json.dumps(data); session.add(row)
        session.commit()


class CreateRequest(BaseModel):
    phone: str = Field(pattern='^' + PHONE + '$')
    consent: StrictBool
    version: int = Field(ge=1)
    request_id: str = Field(min_length=8, max_length=100, pattern=r'^[A-Za-z0-9_-]+$')
    language: Literal['en', 'bn'] = 'en'


class SendRequest(BaseModel):
    approved: StrictBool


class Delivery(BaseModel):
    destinationAddress: str = Field(max_length=40)
    timeStamp: str = Field(min_length=1, max_length=30, pattern=r'^\d+$')
    requestId: str = Field(min_length=1, max_length=128)
    deliveryStatus: Literal['DELIVERED', 'EXPIRED', 'DELETED', 'UNDELIVERABLE', 'ACCEPTED', 'UNKNOWN', 'REJECTED']


class Incoming(BaseModel):
    version: Literal['1.0']
    applicationId: str = Field(max_length=80)
    sourceAddress: str = Field(max_length=40)
    message: str = Field(min_length=1, max_length=160)
    requestId: str = Field(min_length=1, max_length=128)
    encoding: Literal['0']


class PhoneRequest(BaseModel):
    phone: str = Field(pattern='^' + PHONE + '$')
    consent: StrictBool


class PhoneVerify(BaseModel):
    reference: str = Field(min_length=1, max_length=128)
    otp: str = Field(pattern=r'^\d{4,8}$')


def apply_tailor_action(data, action, channel):
    """Shared by SMS replies and the USSD menu. Raises ValueError when not allowed."""
    if action in ('START', 'READY'):
        if data.get('tailor_response') != 'accepted':
            raise ValueError('Accept the request before updating progress.')
        if data.get('fulfilment') == 'ready':
            if action == 'START':
                raise ValueError('This request is already ready.')
            return
        if action == 'START':
            data.update(fulfilment='sewing', progress_at=now(), progress_via=channel)
        else:
            data.update(fulfilment='ready', ready_at=now(), ready_via=channel)
        return
    if data.get('tailor_response'):
        raise ValueError('A tailor response is already recorded.')
    data.update(tailor_response='accepted' if action == 'ACCEPT' else 'declined',
                responded_at=now(), responded_via=channel)


def install_tailoring_routes(app, Owner, get, put, listing, engine, Record):
    def public(record):
        return {key: value for key, value in record.items() if key != 'owner'}

    def all_requests(session):
        return session.exec(select(Record).where(Record.kind == 'tailoring_request')).all()

    @app.get('/api/v1/sms/status')
    def status(owner: Owner, provider=Depends(get_sms_provider)):
        return dict(**provider.status(), inbound_provisioned=flag_enabled('APPLINK_INBOUND_ENABLED', auto_with_credentials=True),
                    phone_verification_enabled=False, caas=get_caas_provider().status(),
                    ussd_enabled=os.getenv('APPLINK_USSD_ENABLED') == 'true')

    @app.post('/api/v1/designs/{design_id}/tailoring-requests')
    def create(design_id: str, body: CreateRequest, owner: Owner):
        if not body.consent:
            raise HTTPException(422, 'Explicit SMS sharing consent is required.')
        if body.language == 'bn' and not unicode_enabled():
            raise HTTPException(409, 'Bangla SMS is not enabled. AppLink must confirm Unicode support first.')
        design = get(owner, 'design', design_id)
        if design['status'] != 'Ready' or body.version != len(design['versions']):
            raise HTTPException(409, 'Approve the current design and measurement version before sharing.')
        # Deterministic owner-scoped key gives DB-enforced idempotency, including
        # concurrent processes. The reference is not a public document/access token.
        key = hashlib.sha256((owner + '\0' + body.request_id).encode()).hexdigest()[:24]
        with lock, Session(engine) as session:
            existing = session.get(Record, key)
            if existing:
                if existing.owner != owner or existing.kind != 'tailoring_request':
                    raise HTTPException(409, 'Idempotency key belongs to another operation.')
                previous = json.loads(existing.payload)
                if (previous['design_id'], previous['version'], previous['phone'], previous.get('language', 'en')) != (design_id, body.version, body.phone, body.language):
                    raise HTTPException(409, 'Idempotency key was already used for different details.')
                return dict(id=key, **previous)
            snapshot = design['versions'][body.version - 1]
            reference = key.upper()
            keyword = os.getenv('APPLINK_INBOUND_KEYWORD', '').strip().upper()
            if keyword and not re.fullmatch(r'[A-Z][A-Z0-9]{0,14}', keyword):
                raise HTTPException(409, 'Invalid server inbound keyword configuration.')
            prefix = keyword + ' ' if keyword else ''
            message = compose_message(body.language, reference, snapshot, prefix,
                                      flag_enabled('APPLINK_INBOUND_ENABLED', auto_with_credentials=True))
            if (body.language == 'en' and len(message) > 160) or sms_parts(message) > MAX_SMS_PARTS:
                raise HTTPException(409, 'Provisioned SMS reply syntax exceeds one message. Shorten the keyword.')
            data = dict(design_id=design_id, version=body.version, phone=body.phone, consent=True,
                        request_id=body.request_id, reference=reference, message=message, provider='applink',
                        language=body.language, sms_parts=sms_parts(message), payment=None, fulfilment=None,
                        status='awaiting_approval', tailor_response=None, created=now(), delivery_events=[])
            session.add(Record(id=key, owner=owner, kind='tailoring_request', payload=json.dumps(data)))
            try:
                session.commit()
            except Exception:
                session.rollback()
                # A concurrent identical create may have won the primary key.
                existing = session.get(Record, key)
                if not existing:
                    raise
                if existing.owner != owner or existing.kind != 'tailoring_request':
                    raise HTTPException(409, 'Idempotency key belongs to another operation.')
                previous = json.loads(existing.payload)
                if (previous['design_id'], previous['version'], previous['phone'], previous.get('language', 'en')) != (design_id, body.version, body.phone, body.language):
                    raise HTTPException(409, 'Idempotency key conflict.')
                data = previous
            return dict(id=key, **data)

    @app.get('/api/v1/tailoring-requests')
    def requests(owner: Owner):
        return [public(r) for r in listing(owner, 'tailoring_request')]

    @app.get('/api/v1/tailoring-requests/{id}')
    def request_status(id: str, owner: Owner):
        return public(get(owner, 'tailoring_request', id))

    @app.post('/api/v1/tailoring-requests/{id}/send')
    def send(id: str, body: SendRequest, owner: Owner, provider=Depends(get_sms_provider)):
        record = get(owner, 'tailoring_request', id)
        if not body.approved:
            raise HTTPException(422, 'Approve the exact SMS recipient and preview first.')
        if not provider.can_send_to(record['phone']):
            raise HTTPException(409, 'Live SMS is disabled, unconfigured, or this recipient lacks operator approval. No SMS was sent.')
        if not record['message'].isascii() and not unicode_enabled():
            # Checked before the claim so a disabled flag cannot strand the request as `unknown`.
            raise HTTPException(409, 'Bangla SMS is currently disabled. No SMS was sent.')
        # Atomically claim exactly one attempt before any network traffic. Never
        # retry accepted/unknown/rejected/sending requests with a reused key.
        with lock, Session(engine) as session:
            row = session.get(Record, id)
            previous = row.payload
            data = json.loads(previous)
            if data['status'] != 'awaiting_approval':
                return dict(id=id, **data)
            data.update(status='sending', approved_at=now())
            claimed = session.execute(update(Record).where(Record.id == id, Record.owner == owner,
                                      Record.payload == previous).values(payload=json.dumps(data)))
            session.commit()
            if claimed.rowcount != 1:
                return get(owner, 'tailoring_request', id)
        try:
            result = provider.send(record['phone'], record['message'])
            changes = dict(status=result.status, provider_code=result.code,
                           provider_request_id=result.request_id, provider_message_id=result.message_id)
        except Exception:
            # Even unexpected adapter errors cannot authorize a duplicate send.
            changes = dict(status='unknown', provider_code=None)
        data.update(**changes, attempted_at=now())
        return put(owner, 'tailoring_request', data, id)

    @app.post('/api/v1/applink/sms/report')
    def delivery(body: Delivery, request: Request):
        callback_allowed(request)
        phone = normalize_address(body.destinationAddress)
        with lock, Session(engine) as session:
            # AppLink's docs do not pin which send-response id the report echoes
            # as `requestId` (the top-level requestId or the per-destination
            # messageId). Both are stored from the gateway response, so accept
            # either, still require the unique matching destination, and reject
            # reports that match neither.
            def matches(row):
                data = json.loads(row.payload)
                return body.requestId in (data.get('provider_message_id'), data.get('provider_request_id'))
            candidates = session.exec(select(Record).where(Record.kind.in_(
                ['tailoring_request', 'tailoring_update_sms']))).all()
            matches = [r for r in candidates if matches(r)]
            if len(matches) != 1 or json.loads(matches[0].payload)['phone'] != phone:
                raise HTTPException(409, 'No matching SMS delivery record.')
            row = matches[0]; data = json.loads(row.payload)
            event = dict(status=body.deliveryStatus, timestamp=body.timeStamp)
            if event not in data['delivery_events']:
                if len(data['delivery_events']) >= 50:
                    raise HTTPException(409, 'Delivery event limit reached.')
                data['delivery_events'].append(event)
                # Keep terminal results stable when a delayed ACCEPTED arrives.
                if data['status'] not in ['delivered', 'expired', 'deleted', 'undeliverable', 'rejected']:
                    data.update(status=body.deliveryStatus.lower(), delivery_updated=now())
                changed = session.execute(update(Record).where(
                    Record.id == row.id, Record.payload == row.payload
                ).values(payload=json.dumps(data)))
                session.commit()
                if changed.rowcount != 1:
                    raise HTTPException(409, 'Delivery state changed. Retry the same callback.')
        return dict(statusCode='S1000', statusDetail='Success.')

    @app.post('/api/v1/applink/sms/receive')
    def receive(body: Incoming, request: Request):
        callback_allowed(request)
        if not flag_enabled('APPLINK_INBOUND_ENABLED', auto_with_credentials=True):
            raise HTTPException(409, 'Inbound SMS is not provisioned/enabled.')
        expected = configured('APPLINK_APP_ID', 'APPLINK_APPLICATION_ID')
        if not expected or not secrets.compare_digest(body.applicationId.encode(), expected.encode()):
            raise HTTPException(403, 'Application mismatch.')
        phone = normalize_address(body.sourceAddress)
        text = body.message.strip().upper()
        keyword = os.getenv('APPLINK_INBOUND_KEYWORD', '').strip().upper()
        if keyword and text.startswith(keyword + ' '):
            text = text[len(keyword):].strip()
        # A provisioned route may strip the keyword before forwarding.
        match = re.fullmatch(r'(ACCEPT|DECLINE|START|READY)\s+([A-F0-9]{24})', text)
        if not phone or not match:
            raise HTTPException(422, 'Expected ACCEPT, DECLINE, START or READY followed by the request reference.')
        with lock, Session(engine) as session:
            row = session.get(Record, match[2].lower())
            if not row or row.kind != 'tailoring_request':
                raise HTTPException(404, 'Request not found.')
            data = json.loads(row.payload)
            if data['phone'] != phone or not data.get('provider_message_id'):
                raise HTTPException(403, 'Sender does not match the SMS recipient.')
            events = data.setdefault('inbound_events', {})
            intent = match[1]
            if body.requestId in events and events[body.requestId] != intent:
                raise HTTPException(409, 'Inbound request ID was reused with different content.')
            if body.requestId in events or body.requestId in (data.get('inbound_request_id'), data.get('ready_request_id')):
                return dict(statusCode='S1000', statusDetail='Success.')
            if len(events) >= 50:
                raise HTTPException(409, 'Inbound event limit reached.')
            # Store normalized intent, not arbitrary inbound message content.
            try:
                apply_tailor_action(data, match[1], 'sms')
            except ValueError as error:
                raise HTTPException(409, str(error))
            data['ready_request_id' if match[1] == 'READY' else 'inbound_request_id'] = body.requestId
            events[body.requestId] = intent
            changed = session.execute(update(Record).where(
                Record.id == row.id, Record.payload == row.payload
            ).values(payload=json.dumps(data)))
            session.commit()
            if changed.rowcount != 1:
                raise HTTPException(409, 'Order changed. Retry the same callback.')
        return dict(statusCode='S1000', statusDetail='Success.')

    @app.get('/api/v1/phone-verification/status')
    def phone_status(owner: Owner):
        return dict(enabled=False, verified=False, provider='unconfigured',
                    reason='AppLink OTP verification activates a subscription. Independent phone verification is not provisioned or approved.')

    @app.post('/api/v1/phone-verification/request')
    def phone_request(body: PhoneRequest, owner: Owner):
        raise HTTPException(409, 'Phone verification is disabled. No OTP or subscription request was sent.')

    @app.post('/api/v1/phone-verification/verify')
    def phone_verify(body: PhoneVerify, owner: Owner):
        raise HTTPException(409, 'Phone verification is disabled. No subscription was activated.')

    # A crash after a claim could have occurred after gateway acceptance. Preserve
    # uncertainty instead of silently retrying and potentially billing twice.
    recover_interrupted_requests(engine, Record)
