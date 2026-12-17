"""Integration regressions: use temporary records and mocked gateways only."""
import json

import pytest
from sqlmodel import Session

from app.applink import get_subscription_notifier
from app.main import Record, app, engine
from test_applink import client, setup


@pytest.mark.parametrize('existing_kind', ['subscription_notification', 'tailoring_request'])
def test_idempotency_key_cannot_cross_service_boundaries(setup, existing_kind):
    from app.applink import SubscriptionResult
    h, _, _, create = setup
    from test_subscription import authorize_report
    authorize_report(h)
    class Notifier:
        def status(self): return {'can_notify': True}
        def notify(self, *args): return SubscriptionResult('accepted', 'S1000')
    app.dependency_overrides[get_subscription_notifier] = Notifier
    try:
        body = dict(phone='+8801912345678', consent=True, status='REGISTERED', request_id='shared-operation-key')
        def notify():
            return client.post('/api/v1/applink/subscription/notify', headers=h, json=body)
        def tailor():
            return create(request_id='shared-operation-key')
        first, second = (notify, tailor) if existing_kind == 'subscription_notification' else (tailor, notify)
        original = first()
        assert original.status_code == 200
        assert second().status_code == 409
        with Session(engine) as session:
            row = session.get(Record, original.json()['id'])
            assert row.kind == existing_kind
    finally:
        app.dependency_overrides.pop(get_subscription_notifier, None)


def test_missing_private_image_returns_not_found(setup):
    from app.main import put, user
    h, _, _, _ = setup
    owner = user(h['Authorization'])
    image = put(owner, 'inspiration', dict(key='missing-release-image.jpg'))
    assert client.get('/api/v1/inspirations/' + image['id'] + '/image', headers=h).status_code == 404
