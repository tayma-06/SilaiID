from test_subscription import auth, client, notifier, body, authorize_report, API


def test_preferences_require_consent_are_private_and_do_not_activate(auth, monkeypatch):
    calls = notifier(monkeypatch)
    url = API + '/preferences'
    assert client.get(url).status_code == 401
    initial = client.get(url, headers=auth).json()
    assert not initial['phone_verified'] and initial['operator_status'] is None
    data = dict(fashion_notifications=True, tailoring_updates=True, frequency='weekly', consent=False)
    assert client.put(url, headers=auth, json=data).status_code == 422
    assert client.put(url, headers=auth, json=dict(data, consent='true')).status_code == 422
    saved = client.put(url, headers=auth, json=dict(data, consent=True)).json()
    assert saved['preferences']['tailoring_updates'] and not saved['activation_available']
    # Preferences and self-asserted phone numbers confer no operator authority.
    assert client.post(API + '/notify', headers=auth, json=body()).status_code == 403
    revoked = client.put(url, headers=auth, json=dict(data, fashion_notifications=False, tailoring_updates=False)).json()
    assert not revoked['preferences']['consent'] and not revoked['unsubscribe_available']
    assert calls == []


def test_verified_binding_only_reports_observed_state_and_needs_preferences(auth, monkeypatch):
    calls = notifier(monkeypatch)
    authorize_report(auth)
    view = client.get(API + '/preferences', headers=auth).json()
    assert view['phone_verified'] and view['phone_suffix'] == '5678' and view['operator_status'] == 'REGISTERED'
    assert client.post(API + '/notify', headers=auth, json=body(phone='+8801812345678')).status_code == 403
    assert client.post(API + '/notify', headers=auth, json=body(status='UNREGISTERED')).status_code == 409
    client.put(API + '/preferences', headers=auth, json=dict(fashion_notifications=False, tailoring_updates=False, consent=False))
    assert client.post(API + '/notify', headers=auth, json=body()).status_code == 409
    assert calls == []
