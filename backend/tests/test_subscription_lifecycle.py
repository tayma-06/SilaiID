"""Lifecycle tests use mocked AppLink HTTP and fixture bindings only."""
import hashlib
import json
import secrets

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session, select

from app.applink import ApplinkSubscriptionManager, get_subscription_manager
from app.config import _read_env, credentials_configured, enabled
from app.main import app, engine, Record, user
from app.subscription_preferences import preference_key

PHONE = '+8801912345678'
API = '/api/v1/applink/subscription'
client = TestClient(app)


@pytest.fixture
def auth():
    app.dependency_overrides.pop(get_subscription_manager, None)
    response = client.post('/api/v1/auth/register', json=dict(
        email=secrets.token_hex(8) + '@example.test', password='test-password'))
    assert response.status_code == 200
    yield {'Authorization': 'Bearer ' + response.json()['token']}
    app.dependency_overrides.pop(get_subscription_manager, None)


def manager(monkeypatch, handler):
    monkeypatch.setenv('APPLINK_APP_ID', 'APP_TEST')
    monkeypatch.setenv('APPLINK_PASSWORD', 'fixture-key')
    monkeypatch.setenv('APPLINK_SUBSCRIPTION_ENABLED', 'true')
    calls = []

    def respond(request):
        calls.append((str(request.url), json.loads(request.content)))
        return handler(request)

    app.dependency_overrides[get_subscription_manager] = lambda: ApplinkSubscriptionManager(
        transport=httpx.MockTransport(respond))
    return calls


def setup_owner(auth, status=None, prefs_consent=True, binding=True):
    owner = user(auth['Authorization'])
    mirror_key = hashlib.sha256(('system:applink\0tel:' + PHONE.removeprefix('+')).encode()).hexdigest()[:24]
    rows = []
    if binding:
        rows.append((hashlib.sha256(('lifecycle-binding' + owner).encode()).hexdigest(),
                     'subscription_binding', owner,
                     dict(phone=PHONE, evidence='fixture-verification', verified_at='2026-12-18')))
    rows.append((preference_key(owner), 'subscription_preferences', owner,
                 dict(fashion_notifications=True, tailoring_updates=False,
                      consent=prefs_consent, frequency='monthly')))
    if status:
        rows.append((mirror_key, 'subscription_status', 'system:applink',
                     dict(subscription_status=status, frequency='monthly', events=[])))
    with Session(engine) as session:
        for row in session.exec(select(Record).where(
                Record.owner == owner, Record.kind == 'subscription_binding')).all():
            session.delete(row)
        stale = session.get(Record, mirror_key)
        if stale:
            session.delete(stale)
        session.commit()
        for key, kind, actor, data in rows:
            row = session.get(Record, key)
            if row:
                row.kind, row.owner, row.payload = kind, actor, json.dumps(data)
            else:
                session.add(Record(id=key, owner=actor, kind=kind, payload=json.dumps(data)))
        session.commit()


def request_body(**changes):
    data = dict(consent=True, request_id='life-' + secrets.token_hex(6))
    data.update(changes)
    return data


def accepted(request):
    state = 'UNREGISTERED' if request.url.path.endswith('/subscription/send') and \
        json.loads(request.content).get('action') == '0' else 'REGISTERED'
    return httpx.Response(200, json=dict(version='1.0', statusCode='S1000', subscriptionStatus=state))


def test_lifecycle_is_disabled_without_credentials(auth):
    status = client.get(API + '/lifecycle', headers=auth).json()
    assert status['can_manage'] is False and status['requires_verified_binding'] is True
    assert client.post(API + '/activate', headers=auth, json=request_body()).status_code == 409


def test_activates_with_action_one_and_is_idempotent(auth, monkeypatch):
    setup_owner(auth)
    calls = manager(monkeypatch, accepted)
    response = client.post(API + '/activate', headers=auth, json=request_body())
    assert response.status_code == 200
    saved = response.json()
    assert saved['status'] == 'activate' and saved['provider_code'] == 'S1000'
    assert saved['subscription_status'] == 'REGISTERED'
    assert 'fixture-key' not in json.dumps(saved)
    url, payload = calls[0]
    assert url.endswith('/subscription/send')
    assert payload['action'] == '1' and payload['subscriberId'] == 'tel:' + PHONE.removeprefix('+')
    assert payload['password'] == 'fixture-key'
    assert client.post(API + '/activate', headers=auth, json=request_body(
        request_id=saved['request_id'])).json()['id'] == saved['id']
    assert len(calls) == 1


def test_cancels_with_action_zero(auth, monkeypatch):
    setup_owner(auth, status='REGISTERED')
    calls = manager(monkeypatch, accepted)
    response = client.post(API + '/cancel', headers=auth, json=request_body())
    assert response.status_code == 200
    assert response.json()['subscription_status'] == 'UNREGISTERED'
    assert calls[0][1]['action'] == '0'


def test_requires_consent_binding_and_saved_preferences(auth, monkeypatch):
    setup_owner(auth)
    manager(monkeypatch, accepted)
    assert client.post(API + '/activate', headers=auth, json=request_body(consent=False)).status_code == 422
    assert client.post(API + '/activate', headers=auth, json=request_body(consent='true')).status_code == 422
    setup_owner(auth, prefs_consent=False)
    assert client.post(API + '/activate', headers=auth, json=request_body()).status_code == 409
    setup_owner(auth, status='REGISTERED')
    assert client.post(API + '/activate', headers=auth, json=request_body()).status_code == 409
    setup_owner(auth, binding=False, status='UNREGISTERED')
    assert client.post(API + '/cancel', headers=auth, json=request_body()).status_code == 403
    assert client.post(API + '/cancel', headers=auth, json=request_body()).status_code == 403


def test_cancel_needs_an_active_subscription(auth, monkeypatch):
    setup_owner(auth, status='UNREGISTERED')
    manager(monkeypatch, accepted)
    response = client.post(API + '/cancel', headers=auth, json=request_body())
    assert response.status_code == 409 and 'no active' in response.json()['detail'].lower()


def test_charging_info_and_base_size(auth, monkeypatch):
    setup_owner(auth, status='REGISTERED')

    def respond(request):
        if request.url.path.endswith('/subscription/getSubscriberChargingInfo'):
            return httpx.Response(200, json=dict(version='1.0', statusCode='S1000', destinationResponses=[dict(
                subscriberId='tel:' + PHONE.removeprefix('+'), subscriptionStatus='REGISTERED',
                lastChargedDate='2026-12-18 10:00:00', lastChargedAmount='30.00 BDT',
                numberType='prepaid', statusCode='S1000')]))
        return httpx.Response(200, json=dict(baseSize='4', version='1.0', statusCode='S1000'))

    calls = manager(monkeypatch, respond)
    info = client.get(API + '/charging-info', headers=auth).json()
    assert info['status'] == 'accepted' and info['subscribers'][0]['last_charged_amount'] == '30.00 BDT'
    base = client.get(API + '/base-size', headers=auth).json()
    assert base == dict(status='accepted', code='S1000', base_size=4)
    assert len(calls) == 2
    assert calls[0][1]['subscriberIds'] == ['tel:' + PHONE.removeprefix('+')]
    assert calls[1][1].get('subscriberIds') is None


def test_rejected_change_is_recorded_without_retry(auth, monkeypatch):
    setup_owner(auth)
    calls = manager(monkeypatch, lambda request: httpx.Response(200, json=dict(statusCode='E1313', statusDetail='secret echoed')))
    data = request_body()
    saved = client.post(API + '/activate', headers=auth, json=data).json()
    assert saved['status'] == 'rejected' and saved['provider_code'] == 'E1313'
    assert 'secret echoed' not in json.dumps(saved)
    client.post(API + '/activate', headers=auth, json=data)
    assert len(calls) == 1


def test_env_file_values_and_automatic_flags(tmp_path, monkeypatch):
    path = tmp_path / '.env'
    path.write_text('APPLINK_APP_ID=APP_FILE\nAPPLINK_PASSWORD="fixture key"\nAPPLINK_CAAS_PRICE_BDT=""\n# ignored\nINVALID LINE\n', encoding='utf-8')
    assert _read_env(path) == {'APPLINK_APP_ID': 'APP_FILE', 'APPLINK_PASSWORD': 'fixture key', 'APPLINK_CAAS_PRICE_BDT': ''}
    for key in ['APPLINK_APP_ID', 'APPLINK_APPLICATION_ID', 'APPLINK_PASSWORD',
                'APPLINK_SMS_ENABLED', 'APPLINK_SUBSCRIPTION_ENABLED']:
        monkeypatch.delenv(key, raising=False)
    assert not credentials_configured()
    assert enabled('APPLINK_SMS_ENABLED', auto_with_credentials=True) is False
    monkeypatch.setenv('APPLINK_APP_ID', 'APP_FILE')
    monkeypatch.setenv('APPLINK_PASSWORD', 'fixture key')
    assert credentials_configured()
    assert enabled('APPLINK_SMS_ENABLED', auto_with_credentials=True) is True
    assert enabled('APPLINK_SUBSCRIPTION_ENABLED', auto_with_credentials=True) is True
    assert enabled('APPLINK_CAAS_ENABLED') is False
    monkeypatch.setenv('APPLINK_SMS_ENABLED', 'false')
    assert enabled('APPLINK_SMS_ENABLED', auto_with_credentials=True) is False
