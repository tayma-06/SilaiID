"""Contract/integration tests use explicit test doubles, never claim model accuracy."""
import io
import json
import secrets

import httpx
import pytest
from fastapi.testclient import TestClient
from PIL import Image
from pydantic import ValidationError
from sqlmodel import Session

from app.main import app, engine, Record, get
from app.vision import (GarmentAttributes, LocalQwenVisionProvider, ManualVisionProvider,
    ProviderStatus, RemoteQwenVisionProvider, VisionInvalidOutput, get_vision_provider, parse_attributes)

def test_local_gpu_server_stays_loopback_and_uses_image(monkeypatch,tmp_path):
    from app.vision import LocalLlamaVisionProvider
    calls=[]
    def handler(request):
        calls.append(str(request.url))
        if request.method=='GET':return httpx.Response(200,json={'status':'ok'})
        body=json.loads(request.content)
        assert body['response_format']['json_schema']['schema']['properties']['neckline']
        assert body['messages'][0]['content'][1]['image_url']['url']=='data:image/jpeg;base64,cGljdHVyZQ=='
        return httpx.Response(200,json={'choices':[{'message':{'content':json.dumps(ATTRIBUTES)}}]})
    p=LocalLlamaVisionProvider(transport=httpx.MockTransport(handler))
    assert p.status().available and not p.status().external
    image=tmp_path/'image.jpg';image.write_bytes(b'picture')
    assert p.analyze(image).neckline=='round'
    assert json.loads(p.trace()['raw_output'])==ATTRIBUTES
    assert all(url.startswith('http://127.0.0.1:8010/') for url in calls)
    monkeypatch.setenv('VISION_LOCAL_URL','http://external.example.test/v1/chat/completions')
    assert not LocalLlamaVisionProvider().status().available

ATTRIBUTES = dict(garment_category='kameez',silhouette='a_line',neckline='round',sleeve_length='three_quarter',
    sleeve_style='straight',visible_pattern='floral',main_colors=[{'name':'sage','hex':'#a6b7a5'}],
    decoration=['print'],uncertain_fields=[{'field':'silhouette','reason':'Hem is cropped.'}])

class TestProvider:
    __test__ = False
    def __init__(self, external=False, fail=False):
        self.external=external; self.fail=fail; self.calls=0
    def status(self):
        return ProviderStatus(provider='test-double',model='test-model-not-real-inference',available=True,external=self.external,
                              destination='https://gpu.example.test' if self.external else None)
    def analyze(self,image):
        self.calls+=1
        assert image.read_bytes().startswith(b'\xff\xd8')
        if self.fail: raise VisionInvalidOutput('Invalid model JSON; continue manually.')
        return GarmentAttributes.model_validate(ATTRIBUTES)

@pytest.fixture
def context():
    with TestClient(app) as client:
        email=secrets.token_hex(6)+'@example.test'
        token=client.post('/api/v1/auth/register',json={'email':email,'password':'test-password'}).json()['token']
        headers={'Authorization':'Bearer '+token}
        image=io.BytesIO();Image.new('RGB',(80,80),'green').save(image,'PNG')
        r=client.post('/api/v1/inspirations',files={'file':('test.png',image.getvalue(),'image/png')},headers=headers)
        yield client,headers,r.json()['id'],email
    app.dependency_overrides.clear()

def test_output_schema_and_no_fabric_or_measurements():
    assert parse_attributes(json.dumps(ATTRIBUTES)).neckline=='round'
    assert parse_attributes('```json\n'+json.dumps(ATTRIBUTES)+'\n```').main_colors[0].hex=='#a6b7a5'
    for text in ['garment is round', '{}',json.dumps(dict(ATTRIBUTES,measurements={'bust':90})),json.dumps(dict(ATTRIBUTES,neckline='guess'))]:
        with pytest.raises(VisionInvalidOutput): parse_attributes(text)
    with pytest.raises(ValidationError): GarmentAttributes.model_validate(dict(ATTRIBUTES,main_colors=[{'name':'bad','hex':'red'}]))
    unknown={k:'unknown' for k in ['garment_category','silhouette','neckline','sleeve_length','sleeve_style','visible_pattern']}
    assert GarmentAttributes.model_validate(dict(unknown,main_colors=[],decoration=['unknown'],uncertain_fields=[]))

def test_prompt_and_schema_support_multi_color_patterns():
    multi=dict(ATTRIBUTES,visible_pattern='color_blocked',main_colors=[
        {'name':'burgundy','hex':'#6b1f2a'},{'name':'orange','hex':'#d9792b'}])
    parsed=GarmentAttributes.model_validate(multi)
    assert [color.name for color in parsed.main_colors]==['burgundy','orange']
    assert 'color_blocked' in str(GarmentAttributes.model_fields['visible_pattern'].annotation)
    assert 'checkered' in str(GarmentAttributes.model_fields['visible_pattern'].annotation)
    from app.vision import PROMPT
    assert 'never collapse a second dominant color' in PROMPT
    assert 'color_blocked' in PROMPT and 'paisley' in PROMPT

def test_second_dominant_color_is_added_for_split_garments(tmp_path):
    from app.vision import augment_detected_colors
    image=Image.new('RGB',(96,96),'#6b1f2a')
    for x in range(48,96):
        for y in range(96):
            image.putpixel((x,y),(217,121,43))
    path=tmp_path/'split.png';image.save(path)
    attributes=GarmentAttributes.model_validate(dict(ATTRIBUTES,main_colors=[{'name':'burgundy','hex':'#6b1f2a'}],uncertain_fields=[]))
    result=augment_detected_colors(attributes,path)
    assert len(result.main_colors)==2
    assert result.main_colors[0].name=='burgundy'
    assert result.main_colors[1].name=='Possible second color'
    assert any(item.field=='main_colors' for item in result.uncertain_fields)
    assert augment_detected_colors(result,path)==result

def test_local_missing_weights_is_honest(monkeypatch,tmp_path):
    monkeypatch.setenv('VISION_MODEL_DIR',str(tmp_path))
    assert not LocalQwenVisionProvider().status().available
    assert not ManualVisionProvider().status().available

def test_analysis_review_persists_without_changing_design(context):
    client,h,image_id,email=context
    provider=TestProvider();app.dependency_overrides[get_vision_provider]=lambda:provider
    assert client.get('/api/v1/vision/status').status_code==401
    r=client.post(f'/api/v1/inspirations/{image_id}/analyze',json={},headers=h)
    assert r.status_code==202 and r.json()['status']=='queued'
    job_id=r.json()['id']
    job=client.get('/api/v1/vision/jobs/'+job_id,headers=h).json()
    assert job['status']=='succeeded' and job['attributes']==GarmentAttributes.model_validate(ATTRIBUTES).model_dump() and provider.calls==1
    assert client.get(f'/api/v1/inspirations/{image_id}/analysis',headers=h).json()['id']==job_id
    assert client.get('/api/v1/designs',headers=h).json()==[]
    review_path=f'/api/v1/inspirations/{image_id}/analyses/{job_id}/review'
    assert client.post(review_path,json={'attributes':ATTRIBUTES,'approved':False},headers=h).status_code==422
    corrected=dict(ATTRIBUTES,neckline='v_neck')
    review=client.post(review_path,json={'attributes':corrected,'approved':True},headers=h).json()
    design=client.post('/api/v1/designs',json={'name':'Reviewed design','neckline':'V-neck','sleeve_style':'Bell','decoration':['lace'],'inspiration_id':image_id,'analysis_review_id':review['id']},headers=h)
    assert design.status_code==200
    assert design.json()['sleeve_style']=='Bell' and design.json()['decoration']==['lace']
    # Reopen an actual DB session: output and review are durable, not frontend/in-memory state.
    with Session(engine) as s:
        stored=s.get(Record,review['id']);assert stored.owner==email
        assert json.loads(stored.payload)['attributes']['neckline']=='v_neck'
        assert json.loads(s.get(Record,job_id).payload)['attributes']['neckline']=='round'
    assert client.post('/api/v1/designs',json={'name':'Wrong photo','analysis_review_id':review['id']},headers=h).status_code==422
    other=client.post('/api/v1/auth/register',json={'email':secrets.token_hex(8)+'@example.test','password':'test-password'}).json()
    oh={'Authorization':'Bearer '+other['token']}
    assert client.get('/api/v1/vision/jobs/'+job_id,headers=oh).status_code==404
    assert client.post(f'/api/v1/inspirations/{image_id}/analyze',json={},headers=oh).status_code==404
    assert client.post(review_path,json={'attributes':corrected,'approved':True},headers=oh).status_code==404
    assert client.post('/api/v1/designs',json={'name':'Stolen review','inspiration_id':image_id,'analysis_review_id':review['id']},headers=oh).status_code==404

def test_remote_consent_is_per_destination(context):
    client,h,image_id,_=context;provider=TestProvider(external=True)
    app.dependency_overrides[get_vision_provider]=lambda:provider
    url=f'/api/v1/inspirations/{image_id}/analyze'
    for body in [{},{'external_opt_in':True},{'external_opt_in':True,'consent_destination':'https://wrong.example.test'}]:
        assert client.post(url,json=body,headers=h).status_code==403
    assert provider.calls==0
    assert client.post(url,json={'external_opt_in':'true'},headers=h).status_code==422
    r=client.post(url,json={'external_opt_in':True,'consent_destination':'https://gpu.example.test'},headers=h)
    assert r.status_code==202 and provider.calls==1
    assert client.get('/api/v1/vision/jobs/'+r.json()['id'],headers=h).json()['external_opt_in'] is True

def test_failure_and_manual_fallback_preserve_image(context):
    client,h,image_id,_=context
    app.dependency_overrides[get_vision_provider]=lambda:ManualVisionProvider()
    url=f'/api/v1/inspirations/{image_id}/analyze'
    assert client.post(url,json={},headers=h).status_code==503
    provider=TestProvider(fail=True);app.dependency_overrides[get_vision_provider]=lambda:provider
    job=client.post(url,json={},headers=h).json()
    assert client.get('/api/v1/vision/jobs/'+job['id'],headers=h).json()['status']=='failed'
    assert client.get(f'/api/v1/inspirations/{image_id}/image',headers=h).status_code==200
    assert client.post('/api/v1/designs',json={'name':'Manual fallback','inspiration_id':image_id},headers=h).status_code==200

def test_remote_adapter_transmits_actual_image_and_validates(monkeypatch,tmp_path):
    monkeypatch.setenv('VISION_REMOTE_URL','https://gpu.example.test/v1/chat/completions')
    image=tmp_path/'image.jpg';image.write_bytes(b'real-test-image-bytes')
    seen=[]
    def handler(request):
        body=json.loads(request.content);seen.append(body)
        assert body['messages'][0]['content'][1]['image_url']['url'].endswith('cmVhbC10ZXN0LWltYWdlLWJ5dGVz')
        assert body['temperature']==0
        return httpx.Response(200,json={'choices':[{'message':{'content':json.dumps(ATTRIBUTES)}}]})
    provider=RemoteQwenVisionProvider(transport=httpx.MockTransport(handler))
    assert provider.status().available and provider.analyze(image).neckline=='round'
    assert len(seen)==1
    monkeypatch.setenv('VISION_REMOTE_URL','http://untrusted.example.test/api')
    assert not RemoteQwenVisionProvider().status().available
    monkeypatch.setenv('VISION_REMOTE_URL','https://user:secret@gpu.example.test/api')
    assert not RemoteQwenVisionProvider().status().available

def test_hosted_ai_is_enabled_by_key_and_keeps_consent_boundary(monkeypatch,tmp_path):
    monkeypatch.setenv('VISION_PROVIDER','hosted')
    monkeypatch.setenv('GEMINI_API_KEY','test-key-not-a-real-secret')
    monkeypatch.delenv('VISION_REMOTE_URL',raising=False)
    monkeypatch.delenv('VISION_REMOTE_MODEL',raising=False)
    monkeypatch.delenv('VISION_REMOTE_TOKEN',raising=False)
    info=get_vision_provider().status()
    assert info.provider=='hosted' and info.available and info.external
    assert info.destination=='https://generativelanguage.googleapis.com'
    assert info.model=='gemini-3.5-flash-lite'
    assert 'test-key-not-a-real-secret' not in str(info)
    image=tmp_path/'image.jpg';image.write_bytes(b'hosted-image-bytes')
    seen=[]
    def handler(request):
        seen.append(request.headers.get('authorization'))
        body=json.loads(request.content)
        assert body['model']=='gemini-3.5-flash-lite'
        assert body['reasoning_effort']=='low'
        assert body['messages'][0]['content'][1]['image_url']['url'].endswith('aG9zdGVkLWltYWdlLWJ5dGVz')
        return httpx.Response(200,json={'choices':[{'message':{'content':json.dumps(ATTRIBUTES)}}]})
    provider=get_vision_provider()
    provider.transport=httpx.MockTransport(handler)
    assert provider.analyze(image).neckline=='round'
    assert seen==['Bearer test-key-not-a-real-secret']
    monkeypatch.setenv('VISION_PROVIDER','auto')
    assert get_vision_provider().status().provider=='hosted'
    monkeypatch.delenv('GEMINI_API_KEY')
    assert not get_vision_provider().status().available

def test_groq_vision_uses_verified_multimodal_model(monkeypatch,tmp_path):
    monkeypatch.setenv('VISION_PROVIDER','groq')
    monkeypatch.setenv('GROQ_API_KEY','groq-test-key-not-a-real-secret')
    for key in ['XAI_API_KEY','GROK_API_KEY','GEMINI_API_KEY','VISION_API_KEY','OPENAI_API_KEY',
                'VISION_REMOTE_URL','VISION_REMOTE_MODEL','VISION_REMOTE_TOKEN']:
        monkeypatch.delenv(key,raising=False)
    info=get_vision_provider().status()
    assert info.provider=='hosted' and info.available and info.external
    assert info.vendor=='groq' and info.model=='qwen/qwen3.8-27b'
    assert info.destination=='https://api.groq.com'
    assert 'groq-test-key-not-a-real-secret' not in str(info)
    image=tmp_path/'image.jpg';image.write_bytes(b'groq-image-bytes')
    seen=[]
    def handler(request):
        seen.append(request.headers.get('authorization'))
        assert str(request.url)=='https://api.groq.com/openai/v1/chat/completions'
        body=json.loads(request.content)
        assert body['model']=='qwen/qwen3.8-27b'
        assert 'max_tokens' not in body and body['max_completion_tokens']==1536
        assert body['response_format']=={'type':'json_object'}
        assert body['messages'][0]['content'][1]['image_url']['url'].endswith('Z3JvcS1pbWFnZS1ieXRlcw==')
        return httpx.Response(200,json={'choices':[{'message':{'content':json.dumps(ATTRIBUTES)}}]})
    provider=get_vision_provider()
    provider.transport=httpx.MockTransport(handler)
    assert provider.analyze(image).neckline=='round'
    assert seen==['Bearer groq-test-key-not-a-real-secret']
    monkeypatch.setenv('GEMINI_API_KEY','test-key-not-a-real-secret')
    monkeypatch.setenv('VISION_PROVIDER','hosted')
    assert get_vision_provider().status().vendor=='groq'
    monkeypatch.setenv('VISION_REMOTE_MODEL','gemini-3.5-flash-lite')
    assert get_vision_provider().status().model=='qwen/qwen3.8-27b'
    monkeypatch.setenv('VISION_PROVIDER','gemini')
    assert get_vision_provider().status().model=='gemini-3.5-flash-lite'

def test_grok_vision_uses_responses_api_with_image(monkeypatch,tmp_path):
    monkeypatch.setenv('VISION_PROVIDER','grok')
    monkeypatch.setenv('GROK_API_KEY','grok-test-key-not-a-real-secret')
    for key in ['GROQ_API_KEY','XAI_API_KEY','GEMINI_API_KEY','VISION_API_KEY','OPENAI_API_KEY',
                'VISION_REMOTE_URL','VISION_REMOTE_MODEL','VISION_REMOTE_TOKEN']:
        monkeypatch.delenv(key,raising=False)
    info=get_vision_provider().status()
    assert info.provider=='hosted' and info.available and info.external
    assert info.vendor=='xai' and info.model=='grok-4.7'
    assert info.destination=='https://api.grok.com'
    assert 'grok-test-key-not-a-real-secret' not in str(info)
    image=tmp_path/'image.jpg';image.write_bytes(b'grok-image-bytes')
    seen=[]
    def handler(request):
        seen.append(request.headers.get('authorization'))
        assert str(request.url)=='https://api.grok.com/v1/responses'
        body=json.loads(request.content)
        assert body['model']=='grok-4.7' and body['max_output_tokens']==1536
        assert body['input'][0]['content'][0]['type']=='input_image'
        assert body['input'][0]['content'][0]['detail']=='high'
        assert body['input'][0]['content'][1]['type']=='input_text'
        assert body['input'][0]['content'][0]['image_url'].endswith('Z3Jvay1pbWFnZS1ieXRlcw==')
        return httpx.Response(200,json={'output':[{'content':[{'type':'output_text','text':json.dumps(ATTRIBUTES)}]}]})
    provider=get_vision_provider()
    provider.transport=httpx.MockTransport(handler)
    assert provider.analyze(image).neckline=='round'
    assert seen==['Bearer grok-test-key-not-a-real-secret']

def test_queue_capacity_is_bounded(context):
    from app.vision_api import slots
    client,h,image_id,_=context;app.dependency_overrides[get_vision_provider]=lambda:TestProvider()
    assert slots.acquire(False); assert slots.acquire(False)
    try:
        assert client.post(f'/api/v1/inspirations/{image_id}/analyze',json={},headers=h).status_code==429
    finally:
        slots.release();slots.release()


def test_local_model_size_is_selectable_and_defaults_to_verified_3b(monkeypatch):
    from app.vision import LocalLlamaVisionProvider
    monkeypatch.delenv('VISION_LOCAL_MODEL', raising=False)
    assert '3B' in LocalLlamaVisionProvider().model
    monkeypatch.setenv('VISION_LOCAL_MODEL', '7b')
    assert LocalLlamaVisionProvider().model == 'ggml-org/Qwen2.5-VL-7B-Instruct-GGUF:Q4_K_M'
    monkeypatch.setenv('VISION_LOCAL_MODEL', '72B')
    assert '3B' in LocalLlamaVisionProvider().model


def test_detailed_dress_construction_round_trips_and_rejects_guessed_sizes(context):
    details = dict(length='maxi', waist='natural', bodice='fitted', skirt='gathered', tiers=2,
                   hem='ruffle', print_scale='large', print_layout='patchwork', notes='Short flowing flutter sleeves.')
    colors = ['#e88870', '#db3264', '#83b9c8', '#b1bc8d', '#f5c1a1']
    attributes = dict(ATTRIBUTES, garment_category='dress', sleeve_style='flutter', visible_pattern='botanical',
                      design_details=details, main_colors=[dict(name=str(i), hex=value) for i, value in enumerate(colors)])
    parsed = parse_attributes(json.dumps(attributes))
    assert parsed.design_details.model_dump() == details
    assert len(parsed.main_colors) == 5
    with pytest.raises(VisionInvalidOutput):
        parse_attributes(json.dumps(dict(attributes, size='M')))
    client, headers, _, _ = context
    response = client.post('/api/v1/designs', headers=headers, json=dict(name='Botanical maxi', garment='Dress',
        pattern='Botanical', sleeve_style='Flutter', details=details, print_colors=colors))
    assert response.status_code == 200
    saved = client.get('/api/v1/designs', headers=headers).json()[0]
    assert saved['details'] == details and saved['print_colors'] == colors
    assert client.post('/api/v1/designs', headers=headers, json=dict(name='Invalid tiers', details={'tiers': 99})).status_code == 422
