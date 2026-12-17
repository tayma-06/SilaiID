"""Inbound AppLink Subscriber Notification tests use no live network.

The callback is a no-op for activation/charging; these tests only verify the
signature/authorization, schema handling and the local subscription mirror.
"""
import json
import secrets
import hashlib

import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session, select

from app.main import app, engine, Record

URL = '/api/v1/applink/webhooks/subscription'
SUBSCRIBER = 'tel:+8801912345678'
PASSWORD = 'fixture-not-a-real-api-key'
client = TestClient(app, client=('192.0.2.10', 1234))

ENV_KEYS = ['APPLINK_APP_ID', 'APPLINK_APPLICATION_ID', 'APPLINK_PASSWORD',
            'APPLINK_CALLBACK_ALLOWED_IPS', 'APPLINK_TRUSTED_PROXY_HOPS',
            'APPLINK_SUBSCRIPTION_NOTIFY_ENABLED']


@pytest.fixture
def setup(monkeypatch):
    for key in ENV_KEYS:
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv('APPLINK_APP_ID', 'APP_TEST')
    monkeypatch.setenv('APPLINK_PASSWORD', PASSWORD)
    monkeypatch.setenv('APPLINK_CALLBACK_ALLOWED_IPS', '192.0.2.10/32')
    with Session(engine) as session:
        for row in session.exec(select(Record).where(Record.kind == 'subscription_status')).all():
            session.delete(row)
        session.commit()
    yield


def mirror():
    with Session(engine) as session:
        return [json.loads(row.payload) for row in
                session.exec(select(Record).where(Record.kind == 'subscription_status')).all()]


def payload(**changes):
    data = dict(timeStamp='20260101120000', version='1.0', applicationId='APP_TEST',
                password=PASSWORD, subscriberId=SUBSCRIBER, frequency='monthly',
                status='REGISTERED')
    data.update(changes)
    return data


def test_valid_notification_acks_and_mirrors_state(setup):
    response = client.post(URL, json=payload())
    assert response.status_code == 200
    assert response.json() == {'statusCode': 'S1000', 'statusDetail': 'Success'}
    rows = mirror()
    assert len(rows) == 1
    row = rows[0]
    assert row['subscriber_id'] == SUBSCRIBER.replace('tel:+', 'tel:')
    assert row['subscription_status'] == 'REGISTERED'
    assert row['frequency'] == 'monthly'
    assert row['last_event_timestamp'] == '20260101120000'
    assert len(row['events']) == 1
    assert PASSWORD not in json.dumps(row)


def test_duplicate_notification_is_idempotent(setup):
    for _ in range(2):
        assert client.post(URL, json=payload()).json()['statusCode'] == 'S1000'
    rows = mirror()
    assert len(rows) == 1 and len(rows[0]['events']) == 1


def test_normalized_subscriber_and_equal_timestamp_cannot_reactivate(setup):
    client.post(URL, json=payload(status='UNREGISTERED'))
    client.post(URL, json=payload(subscriberId=SUBSCRIBER.replace('tel:+', 'tel:')))
    assert len(mirror()) == 1
    assert mirror()[0]['subscription_status'] == 'UNREGISTERED'


def test_existing_legacy_phone_key_is_preserved_and_cannot_regress(setup):
    key = hashlib.sha256(('system:applink\0' + SUBSCRIBER).encode()).hexdigest()[:24]
    with Session(engine) as session:
        session.add(Record(id=key, owner='system:applink', kind='subscription_status', payload=json.dumps(dict(
            subscriber_id=SUBSCRIBER, subscription_status='UNREGISTERED', frequency='monthly',
            last_event_timestamp='20261212120000', events=[]))))
        session.commit()
    client.post(URL, json=payload(subscriberId=SUBSCRIBER.replace('tel:+', 'tel:')))
    assert len(mirror()) == 1 and mirror()[0]['subscription_status'] == 'UNREGISTERED'
    with Session(engine) as session:
        assert session.get(Record, key) is not None


def test_same_timestamp_frequency_change_is_processed(setup):
    client.post(URL, json=payload())
    client.post(URL, json=payload(frequency='weekly'))
    assert mirror()[0]['frequency'] == 'monthly'  # equal timestamps cannot reorder current state
    assert len(mirror()[0]['events']) == 2


def test_newer_status_wins_and_older_event_cannot_regress(setup):
    client.post(URL, json=payload(timeStamp='20260101120000', status='REGISTERED'))
    client.post(URL, json=payload(timeStamp='20260102120000', status='UNREGISTERED'))
    row = mirror()[0]
    assert row['subscription_status'] == 'UNREGISTERED'
    assert len(row['events']) == 2

    client.post(URL, json=payload(timeStamp='20260101090000', status='REGISTERED'))
    row = mirror()[0]
    assert row['subscription_status'] == 'UNREGISTERED'
    assert len(row['events']) == 3


def test_mismatched_application_or_password_is_acked_but_discarded(setup):
    assert client.post(URL, json=payload(password='wrong-password')).status_code == 200
    assert client.post(URL, json=payload(applicationId='APP_OTHER')).status_code == 200
    assert mirror() == []


def test_unconfigured_password_discards_notification(setup, monkeypatch):
    monkeypatch.delenv('APPLINK_PASSWORD')
    assert client.post(URL, json=payload()).status_code == 200
    assert mirror() == []


def test_source_ip_allowlist_enforced_when_configured(setup, monkeypatch):
    monkeypatch.setenv('APPLINK_CALLBACK_ALLOWED_IPS', '198.51.100.1/32')
    assert client.post(URL, json=payload()).status_code == 200
    assert mirror() == []

    monkeypatch.setenv('APPLINK_CALLBACK_ALLOWED_IPS', '192.0.2.10/32')
    assert client.post(URL, json=payload()).status_code == 200
    assert len(mirror()) == 1


def test_trusted_proxy_hop_is_used_for_ip_check(setup, monkeypatch):
    monkeypatch.setenv('APPLINK_CALLBACK_ALLOWED_IPS', '203.0.113.7/32')
    monkeypatch.setenv('APPLINK_TRUSTED_PROXY_HOPS', '1')
    assert client.post(URL, headers={'X-Forwarded-For': '203.0.113.7'}, json=payload()).status_code == 200
    assert len(mirror()) == 1
    # A client-controlled leftmost entry cannot impersonate the allowlisted hop.
    other = payload(subscriberId='tel:+8801911111111', timeStamp='20260102120000')
    assert client.post(URL, headers={'X-Forwarded-For': '203.0.113.7, 198.51.100.9'},
                       json=other).status_code == 200
    assert len(mirror()) == 1


@pytest.mark.parametrize('body,failure', [
    ('not json', None),
    ([1, 2, 3], None),
    ({'timeStamp': '20260101120000'}, None),
    (None, 'status'),
    (None, 'frequency'),
    (None, 'timeStamp'),
])
def test_malformed_or_invalid_payloads_are_acked_and_discarded(setup, body, failure):
    if failure == 'status':
        body = payload(status='ACTIVE')
    elif failure == 'frequency':
        body = payload(frequency='hourly')
    elif failure == 'timeStamp':
        body = payload(timeStamp='20261301120000')
    if isinstance(body, str):
        response = client.post(URL, content=body, headers={'Content-Type': 'application/json'})
    else:
        response = client.post(URL, json=body)
    assert response.status_code == 200
    assert response.json()['statusCode'] == 'S1000'
    assert mirror() == []


def test_inbound_callback_does_not_require_outbound_flag(setup):
    # APPLINK_SUBSCRIPTION_NOTIFY_ENABLED is deliberately unset: the inbound
    # mirror and the outbound reporter are independent.
    assert client.post(URL, json=payload()).status_code == 200
    assert len(mirror()) == 1
