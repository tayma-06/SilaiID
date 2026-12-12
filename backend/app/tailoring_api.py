"""Approved tailoring requests and opt-in AppLink callbacks in the existing DB."""
import hashlib
import ipaddress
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

from .applink import PHONE, get_sms_provider, normalize_address

lock = RLock()


def now():
    return datetime.now(timezone.utc).isoformat()


def recover_interrupted_requests(engine, Record):
    """A claimed send may have reached the gateway before a process crash."""
    with Session(engine) as session:
        for row in session.exec(select(Record).where(Record.kind == 'tailoring_request')).all():
            data = json.loads(row.payload)
            if data['status'] == 'sending':
                data.update(status='unknown', interrupted=True)
                row.payload = json.dumps(data); session.add(row)
        session.commit()


class CreateRequest(BaseModel):
    phone: str = Field(pattern='^' + PHONE + '$')
    consent: StrictBool
    version: int = Field(ge=1)
    request_id: str = Field(min_length=8, max_length=100, pattern=r'^[A-Za-z0-9_-]+$')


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


def install_tailoring_routes(app, Owner, get, put, listing, engine, Record):
    def public(record):
        return {key: value for key, value in record.items() if key != 'owner'}

    def all_requests(session):
        return session.exec(select(Record).where(Record.kind == 'tailoring_request')).all()

    def callback_peer(request):
        # Behind a hosting proxy (e.g. Render) the socket peer is the proxy. With
        # APPLINK_TRUSTED_PROXY_HOPS=N, take the Nth X-Forwarded-For entry from the
        # right: entries appended by our own proxies. Left entries are client-
        # controlled and never trusted. Default 0 uses the socket peer.
        try:
            hops = max(0, int(os.getenv('APPLINK_TRUSTED_PROXY_HOPS', '0')))
        except ValueError:
            hops = 0
        if not hops:
            return request.client.host
        chain = [part.strip() for part in request.headers.get('X-Forwarded-For', '').split(',') if part.strip()]
        return chain[-hops] if len(chain) >= hops else None

    def callback_allowed(request):
        # AppLink docs specify no HMAC signature. Require both a source-IP allowlist
        # and a long shared secret. AppLink cannot add headers, so the secret may be
        # embedded in the registered callback URL as ?token=...
        secret = os.getenv('APPLINK_CALLBACK_TOKEN', '')
        networks = os.getenv('APPLINK_CALLBACK_ALLOWED_IPS', '').split(',')
        try:
            peer = ipaddress.ip_address(callback_peer(request))
            permitted = any(peer in ipaddress.ip_network(n.strip()) for n in networks if n.strip())
        except (ValueError, AttributeError, TypeError):
            peer, permitted = None, False
        supplied = request.headers.get('X-Applink-Callback-Token') or request.query_params.get('token', '')
        if len(secret) < 32 or not permitted or not secrets.compare_digest(secret.encode(), supplied.encode()):
            # Log the peer (never the token) so operators can confirm AppLink's source IP.
            print(f'AppLink callback rejected: peer={peer} ip_permitted={permitted}', flush=True)
            raise HTTPException(403, 'Callback ingress is not authorized.')

    @app.get('/api/v1/sms/status')
    def status(owner: Owner, provider=Depends(get_sms_provider)):
        return dict(**provider.status(), inbound_provisioned=os.getenv('APPLINK_INBOUND_ENABLED') == 'true',
                    phone_verification_enabled=False)

    @app.post('/api/v1/designs/{design_id}/tailoring-requests')
    def create(design_id: str, body: CreateRequest, owner: Owner):
        if not body.consent:
            raise HTTPException(422, 'Explicit SMS sharing consent is required.')
        design = get(owner, 'design', design_id)
        if design['status'] != 'Ready' or body.version != len(design['versions']):
            raise HTTPException(409, 'Approve the current design and measurement version before sharing.')
        # Deterministic owner-scoped key gives DB-enforced idempotency, including
        # concurrent processes. The reference is not a public document/access token.
        key = hashlib.sha256((owner + '\0' + body.request_id).encode()).hexdigest()[:24]
        with lock, Session(engine) as session:
            existing = session.get(Record, key)
            if existing:
                previous = json.loads(existing.payload)
                if (previous['design_id'], previous['version'], previous['phone']) != (design_id, body.version, body.phone):
                    raise HTTPException(409, 'Idempotency key was already used for different details.')
                return dict(id=key, **previous)
            snapshot = design['versions'][body.version - 1]
            reference = key.upper()
            # Deliberately share only approved garment summary/reference, no name,
            # measurements, image, personal notes, PDF URL or public bearer link.
            message = f"silaiD request {reference}: {snapshot['garment']}, {snapshot['neckline']}, {snapshot['sleeves']}, {snapshot['silhouette']}."
            keyword = os.getenv('APPLINK_INBOUND_KEYWORD', '').strip().upper()
            if keyword and not re.fullmatch(r'[A-Z][A-Z0-9]{0,14}', keyword):
                raise HTTPException(409, 'Invalid server inbound keyword configuration.')
            prefix = keyword + ' ' if keyword else ''
            reply = ''
            if os.getenv('APPLINK_INBOUND_ENABLED') == 'true':
                reply = f' Reply {prefix}ACCEPT {reference} or {prefix}DECLINE {reference}.'
                message += reply
            if len(message) > 160:
                # Keep the full reference and reply syntax; omit optional summary.
                message = f'silaiD request {reference}.' + reply
            if len(message) > 160:
                raise HTTPException(409, 'Provisioned SMS reply syntax exceeds one message. Shorten the keyword.')
            data = dict(design_id=design_id, version=body.version, phone=body.phone, consent=True,
                        request_id=body.request_id, reference=reference, message=message, provider='applink',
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
                previous = json.loads(existing.payload)
                if (previous['design_id'], previous['version'], previous['phone']) != (design_id, body.version, body.phone):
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
            matches = [r for r in all_requests(session) if json.loads(r.payload).get('provider_message_id') == body.requestId]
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
                row.payload = json.dumps(data); session.add(row); session.commit()
        return dict(statusCode='S1000', statusDetail='Success.')

    @app.post('/api/v1/applink/sms/receive')
    def receive(body: Incoming, request: Request):
        callback_allowed(request)
        if os.getenv('APPLINK_INBOUND_ENABLED') != 'true':
            raise HTTPException(409, 'Inbound SMS is not provisioned/enabled.')
        if not secrets.compare_digest(body.applicationId, os.getenv('APPLINK_APPLICATION_ID', '')):
            raise HTTPException(403, 'Application mismatch.')
        phone = normalize_address(body.sourceAddress)
        text = body.message.strip().upper()
        keyword = os.getenv('APPLINK_INBOUND_KEYWORD', '').strip().upper()
        if keyword and text.startswith(keyword + ' '):
            text = text[len(keyword):].strip()
        # A provisioned route may strip the keyword before forwarding.
        match = re.fullmatch(r'(ACCEPT|DECLINE)\s+([A-F0-9]{24})', text)
        if not phone or not match:
            raise HTTPException(422, 'Expected ACCEPT or DECLINE followed by the request reference.')
        with lock, Session(engine) as session:
            row = session.get(Record, match[2].lower())
            if not row or row.kind != 'tailoring_request':
                raise HTTPException(404, 'Request not found.')
            data = json.loads(row.payload)
            if data['phone'] != phone or not data.get('provider_message_id'):
                raise HTTPException(403, 'Sender does not match the SMS recipient.')
            if data.get('inbound_request_id') == body.requestId:
                return dict(statusCode='S1000', statusDetail='Success.')
            if data['tailor_response']:
                raise HTTPException(409, 'A tailor response is already recorded.')
            # Store normalized intent, not arbitrary inbound message content.
            data.update(tailor_response='accepted' if match[1] == 'ACCEPT' else 'declined',
                        responded_at=now(), inbound_request_id=body.requestId)
            row.payload = json.dumps(data); session.add(row); session.commit()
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
