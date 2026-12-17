"""Outbound AppLink subscription-notify tests use mocked HTTP only.

No subscription activation, charging, SMS or live API call is performed.
"""
import json
import secrets
import hashlib

import httpx
import pytest
from fastapi.testclient import TestClient

from app.applink import (ApplinkSmsProvider, ApplinkSubscriptionNotifier,
                         get_subscription_notifier)
from app.main import app, engine, Record, user
from sqlmodel import Session

PHONE = '+8801912345678'
API = '/api/v1/applink/subscription'
client = TestClient(app)

ENV_KEYS = ['APPLINK_APP_ID', 'APPLINK_APPLICATION_ID', 'APPLINK_PASSWORD',
            'APPLINK_BASE_URL', 'APPLINK_SENDER_ADDRESS', 'APPLINK_SOURCE_ADDRESS',
            'APPLINK_SUBSCRIPTION_NOTIFY_ENABLED', 'APPLINK_SMS_ENABLED']


@pytest.fixture
def auth(monkeypatch):
    for key in ENV_KEYS:
        monkeypatch.delenv(key, raising=False)
    app.dependency_overrides.pop(get_subscription_notifier, None)
    response = client.post('/api/v1/auth/register', json=dict(
        email=secrets.token_hex(8) + '@example.test', password='test-password'))
    assert response.status_code == 200
    yield {'Authorization': 'Bearer ' + response.json()['token']}
    app.dependency_overrides.pop(get_subscription_notifier, None)


def notifier(monkeypatch, handler=None):
    monkeypatch.setenv('APPLINK_APP_ID', 'APP_TEST')
    monkeypatch.setenv('APPLINK_PASSWORD', 'fixture-not-a-real-api-key')
    monkeypatch.setenv('APPLINK_SUBSCRIPTION_NOTIFY_ENABLED', 'true')
    calls = []

    def respond(request):
        calls.append((str(request.url), json.loads(request.content)))
        if handler:
            return handler(request)
        return httpx.Response(200, json=dict(statusCode='S1000', statusDetail='Request was successfully processed'))

    provider = ApplinkSubscriptionNotifier(transport=httpx.MockTransport(respond))
    app.dependency_overrides[get_subscription_notifier] = lambda: provider
    return calls


def body(**changes):
    data = dict(phone=PHONE, consent=True, status='REGISTERED', frequency='monthly',
                request_id='sub-request-' + secrets.token_hex(4))
    data.update(changes)
    return data


def authorize_report(auth, status='REGISTERED', frequency='monthly'):
    """Trusted binding and authenticated mirror fixture; never a public API shortcut."""
    from app.subscription_preferences import preference_key
    owner = user(auth['Authorization'])
    mirror_key = hashlib.sha256(('system:applink\0tel:' + PHONE.removeprefix('+')).encode()).hexdigest()[:24]
    with Session(engine) as session:
        for key, kind, actor, data in [
            (hashlib.sha256(('binding-test' + owner).encode()).hexdigest(), 'subscription_binding', owner,
             dict(phone=PHONE, evidence='fixture-verification', verified_at='2026-12-13')),
            (preference_key(owner), 'subscription_preferences', owner,
             dict(fashion_notifications=True, tailoring_updates=False, consent=True, frequency=frequency)),
            (mirror_key, 'subscription_status', 'system:applink',
             dict(subscription_status=status, frequency=frequency, events=[])),
        ]:
            row = session.get(Record, key)
            if row:
                row.payload = json.dumps(data)
            else:
                row = Record(id=key, owner=actor, kind=kind, payload=json.dumps(data))
            session.add(row)
        session.commit()


def test_status_is_safe_and_disabled_by_default(auth):
    status = client.get(API + '/status', headers=auth).json()
    assert status['provider'] == 'applink'
    assert status['enabled'] is False and status['can_notify'] is False
    assert status['activates_subscription'] is False and status['live_verified'] is False
    assert status['endpoint'] == 'https://api.applink.com.bd/subscription/notify'
    assert 'APPLINK_PASSWORD' in status['missing']
    assert 'fixture' not in json.dumps(status)


def test_notify_requires_consent_and_valid_fields(auth, monkeypatch):
    calls = notifier(monkeypatch)
    assert client.post(API + '/notify', headers=auth, json=body(consent=False)).status_code == 422
    assert client.post(API + '/notify', headers=auth, json=body(consent='true')).status_code == 422
    assert client.post(API + '/notify', headers=auth, json=body(phone='01712345678')).status_code == 422
    assert client.post(API + '/notify', headers=auth, json=body(status='ACTIVE')).status_code == 422
    assert client.post(API + '/notify', headers=auth, json=body(frequency='hourly')).status_code == 422
    assert not calls


def test_disabled_notifications_do_not_call_provider(auth, monkeypatch):
    calls = notifier(monkeypatch)
    monkeypatch.setenv('APPLINK_SUBSCRIPTION_NOTIFY_ENABLED', 'false')
    response = client.post(API + '/notify', headers=auth, json=body())
    assert response.status_code == 409 and 'No notification was sent' in response.json()['detail']
    assert not calls


def test_outbound_payload_accepted_and_idempotent(auth, monkeypatch):
    calls = notifier(monkeypatch)
    authorize_report(auth)
    data = body()
    response = client.post(API + '/notify', headers=auth, json=data)
    assert response.status_code == 200
    saved = response.json()
    assert saved['status'] == 'accepted' and saved['subscription_status'] == 'REGISTERED'
    assert saved['provider_code'] == 'S1000'
    assert 'fixture-not-a-real-api-key' not in json.dumps(saved)
    assert len(calls) == 1
    url, payload = calls[0]
    assert url.endswith('/subscription/notify') and '/subscription/send' not in url
    assert payload['version'] == '1.0' and payload['applicationId'] == 'APP_TEST'
    assert payload['password'] == 'fixture-not-a-real-api-key'
    assert payload['subscriberId'] == 'tel:' + PHONE.removeprefix('+')
    assert payload['status'] == 'REGISTERED' and payload['frequency'] == 'monthly'
    assert payload['timeStamp'].isdigit() and len(payload['timeStamp']) == 14
    # A repeated request_id is idempotent and never re-notifies.
    again = client.post(API + '/notify', headers=auth, json=data)
    assert again.status_code == 200 and again.json()['status'] == 'accepted'
    assert len(calls) == 1
    # Reusing the key for different details is rejected.
    assert client.post(API + '/notify', headers=auth, json=dict(data, status='UNREGISTERED')).status_code == 409


def test_status_reports_configuration_without_secrets(auth, monkeypatch):
    notifier(monkeypatch)
    status = client.get(API + '/status', headers=auth).json()
    assert status['can_notify'] is True and status['activates_subscription'] is False
    assert 'fixture-not-a-real-api-key' not in json.dumps(status)


@pytest.mark.parametrize('failure,expected', [('rejected', 'rejected'), ('non-json', 'unknown'), ('timeout', 'unknown')])
def test_failures_are_recorded_without_retry(auth, monkeypatch, failure, expected):
    authorize_report(auth, 'UNREGISTERED', 'weekly')
    def handler(request):
        if failure == 'rejected':
            return httpx.Response(200, json=dict(statusCode='E1313', statusDetail='secret echoed'))
        if failure == 'non-json':
            return httpx.Response(200, text='not JSON')
        raise httpx.ReadTimeout('private error', request=request)

    calls = notifier(monkeypatch, handler)
    data = body(status='UNREGISTERED', frequency='weekly')
    response = client.post(API + '/notify', headers=auth, json=data)
    assert response.json()['status'] == expected
    assert 'secret echoed' not in json.dumps(response.json())
    assert 'private error' not in json.dumps(response.json())
    client.post(API + '/notify', headers=auth, json=data)
    assert len(calls) == 1


def test_new_env_names_prefer_legacy_aliases_and_configure_base_url(monkeypatch):
    for key in ENV_KEYS:
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv('APPLINK_APPLICATION_ID', 'APP_LEGACY')
    monkeypatch.setenv('APPLINK_SOURCE_ADDRESS', '77000')
    sms = ApplinkSmsProvider()
    assert sms.application_id == 'APP_LEGACY' and sms.source == '77000'
    assert sms.sms_url == 'https://api.applink.com.bd/sms/send'

    monkeypatch.setenv('APPLINK_APP_ID', 'APP_NEW')
    monkeypatch.setenv('APPLINK_SENDER_ADDRESS', 'SILAID')
    monkeypatch.setenv('APPLINK_BASE_URL', 'https://sandbox.example.test/')
    sms = ApplinkSmsProvider()
    assert sms.application_id == 'APP_NEW' and sms.source == 'SILAID'
    assert sms.sms_url == 'https://sandbox.example.test/sms/send'
    assert ApplinkSubscriptionNotifier().url == 'https://sandbox.example.test/subscription/notify'
