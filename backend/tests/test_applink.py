"""AppLink tests use mocked HTTP only; no SMS, OTP, billing or live API calls."""
import json
import secrets
from concurrent.futures import ThreadPoolExecutor

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session

from app.applink import ApplinkSmsProvider, get_sms_provider
from app.main import app, engine, Record

PHONE = '+8801912345678'
client = TestClient(app, client=('192.0.2.10', 1234))


@pytest.fixture
def setup(monkeypatch):
    for key in ['APPLINK_APPLICATION_ID','APPLINK_PASSWORD','APPLINK_ALLOWED_RECIPIENTS',
                'APPLINK_SMS_ENABLED','APPLINK_CALLBACK_TOKEN','APPLINK_CALLBACK_ALLOWED_IPS','APPLINK_INBOUND_ENABLED','APPLINK_INBOUND_KEYWORD']:
        monkeypatch.delenv(key, raising=False)
    app.dependency_overrides.pop(get_sms_provider, None)
    def account():
        r = client.post('/api/v1/auth/register', json=dict(email=secrets.token_hex(8)+'@example.test', password='test-password'))
        assert r.status_code == 200
        return {'Authorization':'Bearer '+r.json()['token']}
    h, other = account(), account()
    m = client.post('/api/v1/profiles', headers=h, json=dict(name='Approved',bust=90,waist=75,hip=100,shoulder=38,sleeve=50,length=105,approved=True)).json()
    d = client.post('/api/v1/designs',headers=h,json={'name':'Approved design','notes':'PRIVATE NOTES'}).json()['id']
    client.post(f'/api/v1/designs/{d}/confirm',headers=h,json={'measurement_id':m['id'],'approved':True}).raise_for_status()
    payload = dict(phone=PHONE,consent=True,version=1,request_id='test-request-123')
    def create(**changes):
        return client.post(f'/api/v1/designs/{d}/tailoring-requests', headers=h, json=dict(payload,**changes))
    yield h,other,d,create
    app.dependency_overrides.pop(get_sms_provider,None)


def gateway(monkeypatch, handler=None):
    monkeypatch.setenv('APPLINK_APPLICATION_ID','APP_TEST')
    monkeypatch.setenv('APPLINK_PASSWORD','fixture-not-a-real-api-key')
    monkeypatch.setenv('APPLINK_ALLOWED_RECIPIENTS',PHONE)
    monkeypatch.setenv('APPLINK_SMS_ENABLED','true')
    calls=[]
    unique=secrets.token_hex(8)
    def respond(request):
        calls.append(json.loads(request.content))
        if handler:return handler(request)
        return httpx.Response(200,json=dict(version='1.0',statusCode='S1000',requestId='REQUEST-'+unique,destinationResponses=[dict(address='tel:'+PHONE,messageId='MESSAGE-'+unique,statusCode='S1000')]))
    provider=ApplinkSmsProvider(transport=httpx.MockTransport(respond))
    provider.mock_request_id='REQUEST-'+unique
    provider.mock_message_id='MESSAGE-'+unique
    app.dependency_overrides[get_sms_provider]=lambda:provider
    return calls,provider


def callbacks(monkeypatch):
    monkeypatch.setenv('APPLINK_CALLBACK_TOKEN','test-callback-token-'+'x'*32)
    monkeypatch.setenv('APPLINK_CALLBACK_ALLOWED_IPS','192.0.2.10/32')
    return {'X-Applink-Callback-Token':'test-callback-token-'+'x'*32}


def test_creation_ownership_consent_snapshot_and_default_send_block(setup):
    h,other,d,create=setup
    assert create(consent=False).status_code==422
    assert create(consent='true').status_code==422
    assert create(version=2).status_code==409
    record=create().json();again=create().json()
    assert record['id']==again['id'] and record['status']=='awaiting_approval'
    assert record['version']==1 and len(record['message'])<=160
    assert 'PRIVATE' not in record['message'] and '+8801' not in record['message'] and 'http' not in record['message']
    assert create(phone='+8801911111111').status_code==409
    assert client.get('/api/v1/tailoring-requests/'+record['id'],headers=other).status_code==404
    assert client.get('/api/v1/tailoring-requests',headers=other).json()==[]
    assert client.post(f"/api/v1/tailoring-requests/{record['id']}/send",headers=h,json={'approved':True}).status_code==409
    status=client.get('/api/v1/sms/status',headers=h).json()
    assert not status['can_send'] and not status['live_verified']
    assert 'fixture-not-a-real-api-key' not in json.dumps(status)


def test_mock_gateway_acceptance_is_not_delivery_and_duplicate_send_is_safe(setup,monkeypatch):
    h,other,d,create=setup;record=create().json();calls,p=gateway(monkeypatch)
    path=f"/api/v1/tailoring-requests/{record['id']}/send"
    assert client.post(path,headers=other,json={'approved':True}).status_code==404
    assert client.post(path,headers=h,json={'approved':False}).status_code==422
    with ThreadPoolExecutor(max_workers=2) as pool:
        results=list(pool.map(lambda _:client.post(path,headers=h,json={'approved':True}), range(2)))
    assert all(r.status_code==200 for r in results) and len(calls)==1
    assert calls[0]['applicationId']=='APP_TEST' and calls[0]['password']=='fixture-not-a-real-api-key'
    assert calls[0]['destinationAddresses']==['tel:'+PHONE] and calls[0]['deliveryStatusRequest']=='1' and calls[0]['encoding']=='0'
    saved=client.get('/api/v1/tailoring-requests/'+record['id'],headers=h).json()
    assert saved['status']=='accepted' and saved['provider_message_id']==p.mock_message_id
    assert not any(key in saved for key in ['password','applicationId'])
    with Session(engine) as session:
        assert json.loads(session.get(Record,record['id']).payload)['provider_code']=='S1000'


@pytest.mark.parametrize('body,expected',[
    ({'statusCode':'E1303','statusDetail':'secret echoed by provider'},'rejected'),
    ({'statusCode':'S1000'},'unknown'),
    ({'statusCode':'S1000','requestId':'R','destinationResponses':[{'address':'tel:'+PHONE,'statusCode':'E1343'}]},'rejected'),
    ({'statusCode':'S1000','requestId':'R','destinationResponses':[{'address':'tel:+8801911111111','statusCode':'S1000','messageId':'M'}]},'unknown'),
    ([], 'unknown'),
])
def test_gateway_body_errors_are_not_success_and_raw_details_are_not_leaked(setup,monkeypatch,body,expected):
    h,_,_,create=setup;record=create().json()
    calls,_=gateway(monkeypatch,lambda _:httpx.Response(200,json=body))
    path=f"/api/v1/tailoring-requests/{record['id']}/send"
    result=client.post(path,headers=h,json={'approved':True}).json()
    assert result['status']==expected and 'secret echoed' not in json.dumps(result)
    client.post(path,headers=h,json={'approved':True})
    assert len(calls)==1


@pytest.mark.parametrize('failure',['timeout','redirect','non-json'])
def test_uncertain_network_outcomes_are_never_retried(setup,monkeypatch,failure):
    h,_,_,create=setup;record=create().json()
    def handler(request):
        if failure=='timeout':raise httpx.ReadTimeout('private error',request=request)
        if failure=='redirect':return httpx.Response(302,headers={'Location':'https://example.test'})
        return httpx.Response(200,text='not JSON')
    calls,_=gateway(monkeypatch,handler)
    path=f"/api/v1/tailoring-requests/{record['id']}/send"
    assert client.post(path,headers=h,json={'approved':True}).json()['status']=='unknown'
    client.post(path,headers=h,json={'approved':True});assert len(calls)==1


def test_delivery_auth_correlation_replay_and_out_of_order_callback(setup,monkeypatch):
    h,_,_,create=setup;record=create().json();_,p=gateway(monkeypatch)
    client.post(f"/api/v1/tailoring-requests/{record['id']}/send",headers=h,json={'approved':True})
    headers=callbacks(monkeypatch)
    body=dict(destinationAddress='tel:'+PHONE,timeStamp='20261125120000',requestId=p.mock_message_id,deliveryStatus='DELIVERED')
    assert client.post('/api/v1/applink/sms/report',json=body).status_code==403
    # Either gateway-issued id (top-level requestId or per-destination messageId)
    # correlates a report; an id we never stored does not.
    assert client.post('/api/v1/applink/sms/report',headers=headers,json=dict(body,requestId=p.mock_request_id)).json()['statusCode']=='S1000'
    assert client.post('/api/v1/applink/sms/report',headers=headers,json=dict(body,requestId='REQUEST-NOT-OURS')).status_code==409
    assert client.post('/api/v1/applink/sms/report',headers=headers,json=dict(body,destinationAddress='tel:+8801911111111')).status_code==409
    for _ in range(2):assert client.post('/api/v1/applink/sms/report',headers=headers,json=body).json()['statusCode']=='S1000'
    client.post('/api/v1/applink/sms/report',headers=headers,json=dict(body,deliveryStatus='ACCEPTED'))
    saved=client.get('/api/v1/tailoring-requests/'+record['id'],headers=h).json()
    assert saved['status']=='delivered' and len(saved['delivery_events'])==2
    monkeypatch.setenv('APPLINK_CALLBACK_ALLOWED_IPS','198.51.100.1/32')
    assert client.post('/api/v1/applink/sms/report',headers=headers,json=body).status_code==403


@pytest.mark.parametrize('action,response',[('ACCEPT','accepted'),('DECLINE','declined')])
@pytest.mark.parametrize('inbound_flag', ['true', None])
def test_provisioned_tailor_response_has_matching_number_and_separate_status(setup,monkeypatch,action,response,inbound_flag):
    h,_,_,create=setup;monkeypatch.setenv('APPLINK_INBOUND_ENABLED','true')
    monkeypatch.setenv('APPLINK_INBOUND_KEYWORD','SILAID')
    record=create().json();gateway(monkeypatch)
    assert 'SILAID ACCEPT' in record['message'] and len(record['message']) <= 160
    client.post(f"/api/v1/tailoring-requests/{record['id']}/send",headers=h,json={'approved':True})
    headers=callbacks(monkeypatch)
    if inbound_flag is None:
        monkeypatch.delenv('APPLINK_INBOUND_ENABLED')
        assert client.get('/api/v1/sms/status', headers=h).json()['inbound_provisioned']
    body=dict(version='1.0',applicationId='APP_TEST',sourceAddress='tel:'+PHONE,message=f"SILAID {action} {record['reference']}",requestId='INBOUND-1',encoding='0')
    assert client.post('/api/v1/applink/sms/receive',headers=headers,json=dict(body,sourceAddress='tel:+8801911111111')).status_code==403
    assert client.post('/api/v1/applink/sms/receive',headers=headers,json=dict(body,applicationId='OTHER')).status_code==403
    for _ in range(2):assert client.post('/api/v1/applink/sms/receive',headers=headers,json=body).status_code==200
    saved=client.get('/api/v1/tailoring-requests/'+record['id'],headers=h).json()
    assert saved['status']=='accepted' and saved['tailor_response']==response
    monkeypatch.setenv('APPLINK_INBOUND_ENABLED','false')
    assert client.post('/api/v1/applink/sms/receive',headers=headers,json=body).status_code==409


def test_otp_is_disabled_even_with_sms_enabled_and_no_unapproved_recipient(setup,monkeypatch):
    h,_,_,create=setup;calls,provider=gateway(monkeypatch)
    record=create(phone='+8801911111111').json()
    assert client.post(f"/api/v1/tailoring-requests/{record['id']}/send",headers=h,json={'approved':True}).status_code==409
    assert client.get('/api/v1/phone-verification/status',headers=h).json()['enabled'] is False
    assert client.post('/api/v1/phone-verification/request',headers=h,json={'phone':PHONE,'consent':True}).status_code==409
    assert client.post('/api/v1/phone-verification/verify',headers=h,json={'reference':'ref','otp':'123456'}).status_code==409
    assert not calls


def test_restart_preserves_uncertain_attempt_and_original_confirmed_snapshot(setup,monkeypatch):
    from app.tailoring_api import recover_interrupted_requests
    h,_,d,create=setup;record=create().json();calls,_=gateway(monkeypatch)
    client.patch('/api/v1/designs/'+d,headers=h,json={'name':'Changed draft','neckline':'Square'}).raise_for_status()
    assert create(request_id='another-request-123').status_code==409
    assert client.get('/api/v1/tailoring-requests/'+record['id'],headers=h).json()['message']==record['message']
    with Session(engine) as session:
        row=session.get(Record,record['id']);data=json.loads(row.payload);data['status']='sending'
        row.payload=json.dumps(data);session.add(row);session.commit()
    recover_interrupted_requests(engine,Record)
    saved=client.get('/api/v1/tailoring-requests/'+record['id'],headers=h).json()
    assert saved['status']=='unknown' and saved['interrupted']
    client.post(f"/api/v1/tailoring-requests/{record['id']}/send",headers=h,json={'approved':True})
    assert not calls


def test_callback_behind_proxy_uses_trusted_hop_and_query_token(setup,monkeypatch):
    h,_,_,create=setup;record=create().json();_,p=gateway(monkeypatch)
    client.post(f"/api/v1/tailoring-requests/{record['id']}/send",headers=h,json={'approved':True})
    token=callbacks(monkeypatch)['X-Applink-Callback-Token']
    monkeypatch.setenv('APPLINK_CALLBACK_ALLOWED_IPS','203.0.113.7/32')
    body=dict(destinationAddress='tel:'+PHONE,timeStamp='20261125120000',requestId=p.mock_message_id,deliveryStatus='DELIVERED')
    url='/api/v1/applink/sms/report?token='+token
    # Without trusted hops the proxy socket peer is checked, not the forwarded caller.
    assert client.post(url,headers={'X-Forwarded-For':'203.0.113.7'},json=body).status_code==403
    monkeypatch.setenv('APPLINK_TRUSTED_PROXY_HOPS','1')
    assert client.post(url,headers={'X-Forwarded-For':'203.0.113.7'},json=body).json()['statusCode']=='S1000'
    # A client-supplied leftmost entry cannot impersonate the allowlisted gateway.
    assert client.post(url,headers={'X-Forwarded-For':'203.0.113.7, 198.51.100.9'},json=body).status_code==403
    assert client.post(url,json=body).status_code==403
    assert client.post('/api/v1/applink/sms/report?token=wrong',headers={'X-Forwarded-For':'203.0.113.7'},json=body).status_code==403
    assert client.post('/api/v1/applink/sms/report?token=%C3%A9',headers={'X-Forwarded-For':'203.0.113.7'},json=body).status_code==403


def test_health_reports_sms_readiness_without_secret_names(setup,monkeypatch):
    health=client.get('/api/v1/health').json()
    assert health['sms_provider']=='applink' and health['sms_enabled'] is False and health['sms_configured'] is False
    assert 'missing' not in health and 'APPLINK' not in json.dumps(health)
    monkeypatch.setenv('APPLINK_APPLICATION_ID','APP_TEST');monkeypatch.setenv('APPLINK_PASSWORD','x')
    monkeypatch.setenv('APPLINK_ALLOWED_RECIPIENTS',PHONE);monkeypatch.setenv('APPLINK_SMS_ENABLED','true')
    health=client.get('/api/v1/health').json()
    assert health['sms_configured'] is True and health['sms_enabled'] is True
