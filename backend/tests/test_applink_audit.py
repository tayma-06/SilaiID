"""Cross-channel regression checks; all gateways are mocked."""
import hashlib
import json
import secrets

import httpx
from sqlmodel import Session, select

from app.main import app, engine, Record
from app.applink import get_caas_provider, get_ussd_provider
from test_applink import setup, client, callbacks, gateway, PHONE
from test_applink_channels import send, ussd, caas, pay


def event(sid, message='', operation='mo-cont', **changes):
    return dict(dict(version='1.0', applicationId='APP_TEST', message=message,
                     requestId=secrets.token_hex(8), sessionId=sid, ussdOperation=operation,
                     sourceAddress='tel:' + PHONE), **changes)


def test_ussd_replay_binding_expiry_privacy_and_progress(setup, monkeypatch):
    h, _, _, create = setup
    record = create(request_id='audit-ussd-progress').json()
    gateway(monkeypatch); send(h, record)
    sent = ussd(monkeypatch); headers = callbacks(monkeypatch)
    sid = secrets.token_hex(8)
    def post(body): return client.post('/api/v1/applink/ussd/receive', headers=headers, json=body)
    start = event(sid, operation='mo-init')
    assert post(start).status_code == 200
    assert post(start).status_code == 200 and len(sent) == 1
    assert post(dict(start, sourceAddress='tel:+8801812345678')).status_code == 403
    pick = event(sid, '1')
    assert post(pick).status_code == 200
    assert post(pick).status_code == 200 and len(sent) == 2
    assert post(dict(pick, message='2')).status_code == 409
    assert post(event(sid, '1')).status_code == 200
    assert post(event(sid, '2')).status_code == 409  # closed session cannot mutate again
    for action in ('4', '3'):
        sid = secrets.token_hex(8)
        post(event(sid, operation='mo-init')); post(event(sid, '1')); post(event(sid, action))
    saved = client.get('/api/v1/tailoring-requests/' + record['id'], headers=h).json()
    assert saved['fulfilment'] == 'ready' and saved['progress_via'] == 'ussd'
    assert all(len(m['message']) <= 160 and 'PRIVATE' not in m['message'] and 'http' not in m['message'] for m in sent)
    assert post(event('missing-session', '1')).status_code == 409
    sid = secrets.token_hex(8); post(event(sid, operation='mo-init'))
    key = hashlib.sha256(('ussd\0APP_TEST\0' + sid).encode()).hexdigest()
    with Session(engine) as session:
        row = session.get(Record, key); data = json.loads(row.payload)
        data['expires'] = 0; row.payload = json.dumps(data); session.add(row); session.commit()
    assert post(event(sid, '1')).status_code == 409
    app.dependency_overrides.pop(get_ussd_provider, None)


def test_ussd_pages_keep_every_order_reachable(setup, monkeypatch):
    h, _, _, create = setup
    phone = '+8801712345678'
    # Fixture: sent records with distinct private design content are never rendered.
    records = [create(request_id=f'audit-page-{n}', phone=phone).json() for n in range(8)]
    with Session(engine) as session:
        for n, record in enumerate(records):
            row = session.get(Record, record['id']); data = json.loads(row.payload)
            data['provider_message_id'] = f'fixture-{n}'
            row.payload = json.dumps(data); session.add(row)
        session.commit()
    gateway(monkeypatch); sent = ussd(monkeypatch); headers = callbacks(monkeypatch)
    sid = secrets.token_hex(8)
    seen = set()
    for op, message in [('mo-init', ''), ('mo-cont', '9'), ('mo-cont', '9')]:
        result = client.post('/api/v1/applink/ussd/receive', headers=headers,
                             json=event(sid, message, op, sourceAddress='tel:' + phone))
        assert result.status_code == 200
        seen.update(line.split('#')[1].split()[0] for line in sent[-1]['message'].splitlines() if '#' in line)
        assert len(sent[-1]['message']) <= 160 and '0 Exit' in sent[-1]['message']
    assert len(seen) == 8
    app.dependency_overrides.pop(get_ussd_provider, None)


def test_customer_status_sms_consent_ownership_duplicate_and_delivery(setup, monkeypatch):
    h, other, _, create = setup
    record = create(request_id='audit-customer-update').json()
    with Session(engine) as session:
        row = session.get(Record, record['id']); data = json.loads(row.payload)
        data['tailor_response'] = 'accepted'; row.payload = json.dumps(data); session.add(row); session.commit()
    url = '/api/v1/tailoring-requests/' + record['id'] + '/customer-updates'
    message = client.get(url, headers=h).json()['preview']['message']
    body = dict(phone=PHONE, consent=True, approved=True, message=message)
    assert client.post(url + '/send', headers=h, json=body).status_code == 409
    calls, provider = gateway(monkeypatch)
    assert client.post(url + '/send', headers=other, json=body).status_code == 404
    assert client.post(url + '/send', headers=h, json=dict(body, consent=False)).status_code == 422
    assert client.post(url + '/send', headers=h, json=dict(body, message='old status')).status_code == 409
    for _ in range(2): assert client.post(url + '/send', headers=h, json=body).status_code == 200
    assert len(calls) == 1 and 'PRIVATE' not in calls[0]['message']
    notice = dict(destinationAddress='tel:' + PHONE, timeStamp='20261213120000',
                  requestId=provider.mock_message_id, deliveryStatus='DELIVERED')
    assert client.post('/api/v1/applink/sms/report', headers=callbacks(monkeypatch), json=notice).status_code == 200
    assert client.get(url, headers=h).json()['history'][0]['status'] == 'delivered'


def test_caas_cannot_make_sms_paid_or_restart_exhausted_otp(setup, monkeypatch):
    h, _, _, create = setup
    record = create(request_id='audit-optional-billing').json()
    calls = caas(monkeypatch, verify=lambda _: httpx.Response(200, json={'statusCode': 'E1850'}))
    monkeypatch.setenv('APPLINK_CAAS_BRIEF_ENABLED', 'false')
    assert pay(h, record).status_code == 409 and not calls
    gateway(monkeypatch)
    assert send(h, record).status_code == 200  # billing can never block core SMS
    record = create(request_id='audit-otp-exhaustion').json()
    monkeypatch.setenv('APPLINK_CAAS_BRIEF_ENABLED', 'true')
    assert pay(h, record).status_code == 200
    for _ in range(3):
        client.post(f"/api/v1/tailoring-requests/{record['id']}/payment/verify", headers=h, json={'otp': '111111'})
    assert pay(h, record).json()['payment']['status'] == 'failed'
    assert len([url for url, _ in calls if url.endswith('/debit')]) == 1
    app.dependency_overrides.pop(get_caas_provider, None)
