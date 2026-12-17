"""Persistent, replay-safe tailor menu. No customer details leave this module."""
import hashlib
import json
import os
import secrets
import time

from fastapi import Depends, HTTPException, Request
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from .applink import callback_allowed, configured, get_ussd_provider, normalize_address
from .tailoring_api import apply_tailor_action

TTL = 180
RETENTION = 86400
PAGE_SIZE = 3
KIND = 'ussd_session'


def order_state(data):
    return data.get('fulfilment') or data.get('tailor_response') or 'pending'


def install_ussd_routes(app, engine, Record, Incoming):
    def orders(session, phone):
        result = []
        for row in session.exec(select(Record).where(Record.kind == 'tailoring_request')).all():
            data = json.loads(row.payload)
            if data.get('phone') == phone and data.get('provider_message_id'):
                # Never render free-form garment fields, names, photos or measurements.
                result.append(dict(id=row.id, ref=data['reference'][-6:],
                                   state=order_state(data), created=data['created']))
        return sorted(result, key=lambda o: o['created'], reverse=True)

    def menu(state, note=''):
        start = state.get('page', 0) * PAGE_SIZE
        visible = state['orders'][start:start + PAGE_SIZE]
        lines = [note + 'silaiD orders']
        lines += [f"{i} #{o['ref']} ({o['state']})" for i, o in enumerate(visible, 1)]
        if start:
            lines.append('8 Previous')
        if start + PAGE_SIZE < len(state['orders']):
            lines.append('9 Next')
        return '\n'.join(lines + ['0 Exit'])

    def detail(order):
        return (f"#{order['ref']} Status: {order['state']}\n1 Accept\n2 Decline"
                '\n3 Mark ready\n4 Start sewing\n0 Back')

    def respond(session, state, text):
        if state['step'] == 'start':
            state.update(step='list', orders=orders(session, state['phone']), page=0)
            if not state['orders']:
                return 'silaiD: no open orders for this number.', True
            return menu(state), False
        if state['step'] == 'list':
            if text == '0':
                return 'silaiD: goodbye.', True
            page = state['page']
            if text == '8' and page:
                state['page'] -= 1
                return menu(state), False
            if text == '9' and (page + 1) * PAGE_SIZE < len(state['orders']):
                state['page'] += 1
                return menu(state), False
            visible = state['orders'][page * PAGE_SIZE:(page + 1) * PAGE_SIZE]
            if text in ('1', '2', '3') and int(text) <= len(visible):
                state.update(step='order', selected=visible[int(text) - 1])
            else:
                return menu(state, 'Invalid choice. '), False
        elif text == '0':
            state.update(step='start')
            return respond(session, state, '')
        else:
            action = {'1': 'ACCEPT', '2': 'DECLINE', '3': 'READY', '4': 'START'}.get(text)
            if action:
                row = session.get(Record, state['selected']['id'])
                data = json.loads(row.payload) if row and row.kind == 'tailoring_request' else {}
                if data.get('phone') != state['phone'] or not data.get('provider_message_id'):
                    return 'silaiD: order unavailable.', True
                try:
                    apply_tailor_action(data, action, 'ussd')
                except ValueError as error:
                    return str(error), True
                changed = session.execute(update(Record).where(
                    Record.id == row.id, Record.payload == row.payload
                ).values(payload=json.dumps(data)))
                if changed.rowcount != 1:
                    raise HTTPException(409, 'Order changed. Retry the same callback.')
                return f"silaiD: #{state['selected']['ref']} {order_state(data)}. Thank you.", True
        # Refresh selected status rather than showing a stale snapshot.
        row = session.get(Record, state['selected']['id'])
        data = json.loads(row.payload) if row else {}
        if data.get('phone') != state['phone'] or not data.get('provider_message_id'):
            return 'silaiD: order unavailable.', True
        state['selected']['state'] = order_state(data)
        return detail(state['selected']), False

    @app.post('/api/v1/applink/ussd/receive')
    def receive(body: Incoming, request: Request, ussd=Depends(get_ussd_provider)):
        callback_allowed(request)
        if os.getenv('APPLINK_USSD_ENABLED') != 'true':
            raise HTTPException(409, 'USSD is not provisioned/enabled.')
        expected = configured('APPLINK_APP_ID', 'APPLINK_APPLICATION_ID')
        if not expected or not secrets.compare_digest(body.applicationId.encode(), expected.encode()):
            raise HTTPException(403, 'Application mismatch.')
        phone = normalize_address(body.sourceAddress)
        if not phone:
            raise HTTPException(422, 'Unsupported subscriber address.')
        if body.ussdOperation not in ('mo-init', 'mo-cont'):
            raise HTTPException(422, 'Expected subscriber USSD input.')
        key = hashlib.sha256(('ussd\0' + expected + '\0' + body.sessionId).encode()).hexdigest()
        fingerprint = hashlib.sha256((body.ussdOperation + '\0' + body.message).encode()).hexdigest()
        clock = time.time()
        with Session(engine) as session:
            row = session.get(Record, key)
            if row and row.kind != KIND:
                raise HTTPException(409, 'Session reference conflict.')
            state = json.loads(row.payload) if row else None
            if state and state['phone'] != phone:
                raise HTTPException(403, 'Session belongs to another subscriber.')
            if state and body.requestId in state['events']:
                if state['events'][body.requestId] != fingerprint:
                    raise HTTPException(409, 'Request ID reused with different input.')
                return dict(statusCode='S1000', statusDetail='Success.')
            if state and (state['expires'] < clock or state.get('closed')):
                raise HTTPException(409, 'Session ended. Dial again with a new session.')
            if not state:
                if body.ussdOperation != 'mo-init':
                    raise HTTPException(409, 'Session expired. Dial again.')
                existing = session.exec(select(Record).where(Record.kind == KIND)).all()
                active = 0
                for old in existing:
                    expiry = json.loads(old.payload)['expires']
                    if expiry < clock - RETENTION:
                        session.delete(old)
                    elif expiry >= clock:
                        active += 1
                if active >= 1000:
                    raise HTTPException(503, 'USSD busy. Try again shortly.')
                state = dict(step='start', phone=phone, events={})
            elif body.ussdOperation == 'mo-init':
                raise HTTPException(409, 'Session already started.')
            if len(state['events']) >= 100:
                raise HTTPException(409, 'Session input limit reached. Dial again.')
            message, final = respond(session, state, body.message.strip())
            state.update(expires=clock + TTL, closed=final)
            state['events'][body.requestId] = fingerprint
            # Order transition and replay receipt commit together before replying.
            if row:
                changed = session.execute(update(Record).where(
                    Record.id == key, Record.payload == row.payload
                ).values(payload=json.dumps(state)))
                if changed.rowcount != 1:
                    raise HTTPException(409, 'Session changed. Retry the same callback.')
            else:
                session.add(Record(id=key, owner='system:applink', kind=KIND, payload=json.dumps(state)))
            try:
                session.commit()
            except IntegrityError:
                session.rollback()
                raise HTTPException(409, 'Session changed. Retry the same callback.')
        try:
            code = ussd.send(body.sessionId, phone, message, final)
        except Exception:
            code = None
        # No automatic resend: an ambiguous USSD send may also incur a charge.
        if code != 'S1000':
            print('AppLink USSD reply unconfirmed; no automatic retry.', flush=True)
        return dict(statusCode='S1000', statusDetail='Success.')
