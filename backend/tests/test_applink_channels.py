"""Bangla SMS, READY replies, CaaS payments and the USSD tailor menu.

Mocked AppLink HTTP only: no SMS, USSD, charging or OTP reaches a real gateway.
"""
import json
import secrets

import httpx
import pytest

from app.applink import ApplinkCaasProvider, ApplinkUssdProvider, get_caas_provider, get_ussd_provider, sms_parts
from app.main import app
from test_applink import PHONE, callbacks, client, gateway, setup  # noqa: F401  (fixture import)

PAYER = '+8801812345678'


@pytest.fixture(autouse=True)
def clean_env(monkeypatch):
    for key in ['APPLINK_SMS_UNICODE', 'APPLINK_CAAS_ENABLED', 'APPLINK_CAAS_PRICE_BDT', 'APPLINK_CAAS_ALLOWED_PAYERS',
                'APPLINK_USSD_ENABLED', 'APPLINK_TRUSTED_PROXY_HOPS']:
        monkeypatch.delenv(key, raising=False)
    yield
    app.dependency_overrides.pop(get_caas_provider, None)
    app.dependency_overrides.pop(get_ussd_provider, None)


def send(h, record):
    return client.post(f"/api/v1/tailoring-requests/{record['id']}/send", headers=h, json={'approved': True})


def test_sms_parts_counts_gsm_and_unicode():
    assert sms_parts('a' * 160) == 1 and sms_parts('a' * 161) == 2
    assert sms_parts('ক' * 70) == 1 and sms_parts('ক' * 71) == 2 and sms_parts('ক' * 201) == 3


def test_sms_parts_counts_escape_characters_and_surrogate_pairs():
    assert sms_parts('^' * 81) == 2
    assert sms_parts('😀' * 36) == 2
    assert sms_parts('é' * 160) == 1


@pytest.mark.parametrize('code', ['S1000', 'P9999'])
def test_debit_requires_documented_pending_code(setup, monkeypatch, code):
    h, _, _, create = setup
    record = create(request_id='unexpected-debit-' + code).json()
    calls = caas(monkeypatch, debit=lambda p: httpx.Response(200, json=dict(
        statusCode=code, requestCorrelator='CORR-1')))
    assert pay(h, record).json()['payment']['status'] == 'unknown'
    assert pay(h, record).json()['payment']['status'] == 'unknown'
    assert len(calls) == 1


def test_channels_honor_configured_base_url(monkeypatch):
    caas(monkeypatch)
    monkeypatch.setenv('APPLINK_USSD_ENABLED', 'true')
    monkeypatch.setenv('APPLINK_BASE_URL', 'http://127.0.0.1:8089/')
    urls = []
    def respond(request):
        urls.append(str(request.url))
        return httpx.Response(200, json={'statusCode': 'S1000'})
    transport = httpx.MockTransport(respond)
    ApplinkUssdProvider(transport).send('test', PAYER, 'Goodbye', True)
    provider = ApplinkCaasProvider(transport)
    provider.debit(PAYER, 'test', '5.00')
    provider.verify(PAYER, 'test', '123456')
    assert urls == ['http://127.0.0.1:8089' + path for path in (
        '/ussd/send', '/caas/direct/debit', '/caas/otp/verify')]


@pytest.mark.parametrize('amount', [None, '1.00', 'NaN', 'Infinity'])
def test_charge_notice_rejects_incorrect_amount(setup, monkeypatch, amount):
    h, _, _, create = setup
    record = create(request_id='amount-check-' + str(amount).replace('.', '-')).json()
    caas(monkeypatch)
    external = pay(h, record).json()['payment']['external_id']
    headers = callbacks(monkeypatch)
    response = client.post('/api/v1/applink/caas/notify', headers=headers, json=dict(
        externalTrxId=external, statusCode='S1000', paidAmount=amount, internalTrxId='INT-1'))
    assert response.status_code == 409
    assert 'Paid amount' in response.json()['detail']
    assert client.get('/api/v1/tailoring-requests/' + record['id'], headers=h).json()['payment']['status'] == 'otp_sent'


def test_payment_response_cannot_overwrite_settled_callback(setup, monkeypatch):
    h, _, _, create = setup
    record = create(request_id='payment-callback-race').json()
    headers = callbacks(monkeypatch)
    def respond(payload):
        notice = dict(externalTrxId=payload['externalTrxId'], statusCode='S1000', paidAmount='5.00')
        assert client.post('/api/v1/applink/caas/notify', headers=headers, json=notice).status_code == 200
        return httpx.Response(200, json=dict(statusCode='P1003', requestCorrelator='CORR-1'))
    caas(monkeypatch, debit=respond)
    assert pay(h, record).json()['payment']['status'] == 'paid'


def test_bangla_sms_is_opt_in_and_capped(setup, monkeypatch):
    h, _, _, create = setup
    assert create(language='bn').status_code == 409
    monkeypatch.setenv('APPLINK_SMS_UNICODE', 'true')
    monkeypatch.setenv('APPLINK_INBOUND_ENABLED', 'true')
    record = create(language='bn', request_id='bangla-request-1').json()
    assert 'দর্জি অনুরোধ' in record['message'] and 'ACCEPT ' + record['reference'] in record['message']
    assert record['language'] == 'bn' and 1 <= record['sms_parts'] <= 3
    # Same idempotency key with another language is a conflict, not a silent reuse.
    assert create(language='en', request_id='bangla-request-1').status_code == 409
    calls, _ = gateway(monkeypatch)
    monkeypatch.setenv('APPLINK_SMS_UNICODE', 'false')
    assert send(h, record).status_code == 409 and calls == []
    assert client.get('/api/v1/tailoring-requests/' + record['id'], headers=h).json()['status'] == 'awaiting_approval'
    monkeypatch.setenv('APPLINK_SMS_UNICODE', 'true')
    assert send(h, record).json()['status'] == 'accepted'
    assert calls[0]['message'] == record['message'] and calls[0]['encoding'] == '0'


def test_english_message_records_one_part(setup):
    _, _, _, create = setup
    record = create(request_id='english-parts-1').json()
    assert record['language'] == 'en' and record['sms_parts'] == 1


def test_ready_reply_requires_acceptance(setup, monkeypatch):
    h, _, _, create = setup
    monkeypatch.setenv('APPLINK_INBOUND_ENABLED', 'true')
    record = create(request_id='ready-flow-1').json(); gateway(monkeypatch); send(h, record)
    headers = callbacks(monkeypatch)
    body = dict(version='1.0', applicationId='APP_TEST', sourceAddress='tel:' + PHONE, encoding='0',
                message=f"READY {record['reference']}", requestId='IN-READY-1')
    assert client.post('/api/v1/applink/sms/receive', headers=headers, json=body).status_code == 409
    accept = dict(body, message=f"ACCEPT {record['reference']}", requestId='IN-ACCEPT-1')
    assert client.post('/api/v1/applink/sms/receive', headers=headers, json=accept).status_code == 200
    for _ in range(2):
        assert client.post('/api/v1/applink/sms/receive', headers=headers, json=dict(body, requestId='IN-READY-2')).status_code == 200
    saved = client.get('/api/v1/tailoring-requests/' + record['id'], headers=h).json()
    assert saved['tailor_response'] == 'accepted' and saved['fulfilment'] == 'ready' and saved['ready_via'] == 'sms'


def caas(monkeypatch, debit=None, verify=None):
    monkeypatch.setenv('APPLINK_CAAS_ENABLED', 'true')
    monkeypatch.setenv('APPLINK_CAAS_BRIEF_ENABLED', 'true')
    monkeypatch.setenv('APPLINK_CAAS_PRICE_BDT', '5.00')
    monkeypatch.setenv('APPLINK_CAAS_ALLOWED_PAYERS', PAYER)
    monkeypatch.setenv('APPLINK_APPLICATION_ID', 'APP_TEST')
    monkeypatch.setenv('APPLINK_PASSWORD', 'fixture-not-a-real-api-key')
    calls = []

    def respond(request):
        payload = json.loads(request.content); calls.append((request.url.path, payload))
        if request.url.path.endswith('/caas/direct/debit'):
            return debit(payload) if debit else httpx.Response(200, json=dict(
                statusCode='P1003', requestCorrelator='CORR-1', internalTrxId='INT-1', externalTrxId=payload['externalTrxId']))
        return verify(payload) if verify else httpx.Response(200, json=dict(statusCode='S1000'))
    app.dependency_overrides[get_caas_provider] = lambda: ApplinkCaasProvider(transport=httpx.MockTransport(respond))
    return calls


def pay(h, record, **changes):
    return client.post(f"/api/v1/tailoring-requests/{record['id']}/payment", headers=h,
                       json=dict(dict(phone=PAYER, consent=True, amount='5.00'), **changes))


def test_payment_disabled_mismatched_or_unapproved_never_charges(setup, monkeypatch):
    h, other, _, create = setup
    record = create(request_id='pay-guards-1').json()
    assert pay(h, record).status_code == 409
    calls = caas(monkeypatch)
    assert pay(h, record, consent=False).status_code == 422
    assert pay(h, record, amount='1.00').status_code == 409
    assert pay(h, record, phone='+8801711111111').status_code == 409
    assert pay(other, record).status_code == 404
    assert calls == []


def test_optional_payment_otp_flow(setup, monkeypatch):
    h, _, _, create = setup
    record = create(request_id='pay-flow-1').json()
    codes = iter(['E1850', 'S1000'])
    calls = caas(monkeypatch, verify=lambda p: httpx.Response(200, json=dict(statusCode=next(codes))))
    sms_calls, _ = gateway(monkeypatch)
    started = pay(h, record).json()
    assert started['payment']['status'] == 'otp_sent' and started['payment']['amount'] == '5.00'
    debit = calls[0][1]
    assert debit['subscriberId'] == 'tel:8801812345678' and debit['Currency'] == 'BDT' and debit['amount'] == '5.00'
    assert pay(h, record).json()['payment']['status'] == 'otp_sent' and len(calls) == 1  # no second charge
    wrong = client.post(f"/api/v1/tailoring-requests/{record['id']}/payment/verify", headers=h, json={'otp': '111111'}).json()
    assert wrong['payment']['status'] == 'otp_sent' and wrong['payment']['otp_attempts'] == 1
    paid = client.post(f"/api/v1/tailoring-requests/{record['id']}/payment/verify", headers=h, json={'otp': '123456'}).json()
    assert paid['payment']['status'] == 'paid' and calls[-1][1]['referenceNo'] == 'CORR-1'
    stored = client.get('/api/v1/tailoring-requests/' + record['id'], headers=h).json()['payment']
    assert not any('otp' == k or v in ('123456', '111111') for k, v in stored.items())
    assert send(h, record).json()['status'] == 'accepted' and len(sms_calls) == 1
    assert pay(h, record).status_code == 409  # already sent


def test_ambiguous_debit_is_unknown_and_not_retried(setup, monkeypatch):
    h, _, _, create = setup
    record = create(request_id='pay-unknown-1').json()
    calls = caas(monkeypatch, debit=lambda p: httpx.Response(500))
    assert pay(h, record).json()['payment']['status'] == 'unknown'
    assert pay(h, record).json()['payment']['status'] == 'unknown' and len(calls) == 1


def test_rejected_debit_allows_bounded_new_attempts(setup, monkeypatch):
    h, _, _, create = setup
    record = create(request_id='pay-reject-1').json()
    calls = caas(monkeypatch, debit=lambda p: httpx.Response(200, json=dict(statusCode='E1308')))
    ids = {pay(h, record).json()['payment']['external_id'] for _ in range(3)}
    assert len(ids) == 3 and pay(h, record).status_code == 409 and len(calls) == 3


def test_charge_notification_requires_gate_and_known_reference(setup, monkeypatch):
    h, _, _, create = setup
    record = create(request_id='pay-notify-1').json(); caas(monkeypatch)
    external = pay(h, record).json()['payment']['external_id']
    notice = dict(externalTrxId=external, statusCode='S1000', paidAmount='5.00', internalTrxId='INT-1')
    assert client.post('/api/v1/applink/caas/notify', json=notice).status_code == 403
    headers = callbacks(monkeypatch)
    assert client.post('/api/v1/applink/caas/notify', headers=headers, json=dict(notice, externalTrxId='999')).status_code == 409
    # externalTrxId correlates the attempt; a mismatched internalTrxId is rejected too.
    assert client.post('/api/v1/applink/caas/notify', headers=headers, json=dict(notice, internalTrxId='INT-OTHER')).status_code == 409
    assert client.post('/api/v1/applink/caas/notify', headers=headers, json=notice).json()['statusCode'] == 'S1000'
    saved = client.get('/api/v1/tailoring-requests/' + record['id'], headers=h).json()['payment']
    assert saved['status'] == 'paid' and saved['notification']['paid_amount'] == '5.00'


def ussd(monkeypatch):
    monkeypatch.setenv('APPLINK_USSD_ENABLED', 'true')
    sent = []

    def respond(request):
        sent.append(json.loads(request.content)); return httpx.Response(200, json=dict(statusCode='S1000'))
    app.dependency_overrides[get_ussd_provider] = lambda: ApplinkUssdProvider(transport=httpx.MockTransport(respond))
    return sent


def dial(headers, session, message='', operation='mo-cont', phone=PHONE):
    return client.post('/api/v1/applink/ussd/receive', headers=headers, json=dict(
        version='1.0', applicationId='APP_TEST', message=message, requestId='R-' + secrets.token_hex(8),
        sessionId=session, ussdOperation=operation, sourceAddress='tel:' + phone, encoding='440'))


def test_ussd_menu_lets_tailor_accept_and_mark_ready(setup, monkeypatch):
    h, _, _, create = setup
    record = create(request_id='ussd-flow-1').json(); gateway(monkeypatch); send(h, record)
    headers = callbacks(monkeypatch)
    assert dial(headers, 'S0', operation='mo-init').status_code == 409
    sent = ussd(monkeypatch)
    short = '#' + record['reference'][-6:]
    assert dial(headers, 'S1', operation='mo-init').json()['statusCode'] == 'S1000'
    assert short in sent[-1]['message'] and sent[-1]['ussdOperation'] == 'mt-cont'
    assert sent[-1]['encoding'] == '440' and sent[-1]['destinationAddress'] == 'tel:' + PHONE
    dial(headers, 'S1', '7'); assert sent[-1]['message'].startswith('Invalid choice.')
    dial(headers, 'S1', '1'); assert '3 Mark ready' in sent[-1]['message']
    dial(headers, 'S1', '3'); assert 'Accept the request' in sent[-1]['message'] and sent[-1]['ussdOperation'] == 'mt-fin'
    dial(headers, 'S2', operation='mo-init'); dial(headers, 'S2', '1'); dial(headers, 'S2', '1')
    assert 'accepted' in sent[-1]['message'] and sent[-1]['ussdOperation'] == 'mt-fin'
    dial(headers, 'S3', operation='mo-init'); assert '(accepted)' in sent[-1]['message']
    dial(headers, 'S3', '1'); dial(headers, 'S3', '3')
    saved = client.get('/api/v1/tailoring-requests/' + record['id'], headers=h).json()
    assert saved['tailor_response'] == 'accepted' and saved['responded_via'] == 'ussd'
    assert saved['fulfilment'] == 'ready' and saved['ready_via'] == 'ussd'
    dial(headers, 'S4', operation='mo-init')
    assert short in sent[-1]['message'] and '(ready)' in sent[-1]['message']


def test_ussd_other_numbers_and_unsent_requests_see_nothing(setup, monkeypatch):
    h, _, _, create = setup
    lonely = '+8801612345678'
    create(request_id='ussd-unsent-1', phone=lonely)
    monkeypatch.setenv('APPLINK_APPLICATION_ID', 'APP_TEST'); monkeypatch.setenv('APPLINK_PASSWORD', 'x')
    sent = ussd(monkeypatch); headers = callbacks(monkeypatch)
    dial(headers, 'U1', operation='mo-init', phone=lonely)
    assert sent[-1]['message'] == 'silaiD: no open orders for this number.' and sent[-1]['ussdOperation'] == 'mt-fin'
    dial(headers, 'U2', operation='mo-init', phone='+8801711111111')
    assert sent[-1]['message'] == 'silaiD: no open orders for this number.'
    assert client.post('/api/v1/applink/ussd/receive', json=dict(
        version='1.0', applicationId='APP_TEST', message='', requestId='X', sessionId='U3',
        ussdOperation='mo-init', sourceAddress='tel:' + PHONE)).status_code == 403


def test_interrupted_payment_recovers_as_unknown(setup, monkeypatch):
    from sqlmodel import Session
    from app.main import Record, engine
    from app.tailoring_api import recover_interrupted_requests
    h, _, _, create = setup
    record = create(request_id='pay-crash-1').json()
    with Session(engine) as session:
        row = session.get(Record, record['id']); data = json.loads(row.payload)
        data['payment'] = dict(status='verifying', payer=PAYER); row.payload = json.dumps(data)
        session.add(row); session.commit()
    recover_interrupted_requests(engine, Record)
    saved = client.get('/api/v1/tailoring-requests/' + record['id'], headers=h).json()['payment']
    assert saved['status'] == 'unknown' and saved['interrupted'] is True


def test_payment_config_change_mid_flight_does_not_strand_request(setup, monkeypatch):
    h, _, _, create = setup
    record = create(request_id='pay-midflight-1').json(); caas(monkeypatch)
    real = ApplinkCaasProvider.debit
    def flaky(self, *args):
        raise PermissionError('allowlist changed')
    monkeypatch.setattr(ApplinkCaasProvider, 'debit', flaky)
    assert pay(h, record).json()['payment']['status'] == 'rejected'
    monkeypatch.setattr(ApplinkCaasProvider, 'debit', real)
    assert pay(h, record).json()['payment']['status'] == 'otp_sent'


def test_callbacks_reject_when_application_id_is_unconfigured(setup, monkeypatch):
    monkeypatch.delenv('APPLINK_APPLICATION_ID', raising=False)
    monkeypatch.setenv('APPLINK_INBOUND_ENABLED', 'true')
    ussd(monkeypatch); headers = callbacks(monkeypatch)
    body = dict(version='1.0', applicationId='', message='', requestId='E', sessionId='E1',
                ussdOperation='mo-init', sourceAddress='tel:' + PHONE)
    assert client.post('/api/v1/applink/ussd/receive', headers=headers, json=body).status_code == 403
    sms = dict(version='1.0', applicationId='ঙ', sourceAddress='tel:' + PHONE, message='ACCEPT X', requestId='E2', encoding='0')
    assert client.post('/api/v1/applink/sms/receive', headers=headers, json=sms).status_code == 403
