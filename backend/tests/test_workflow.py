import io

from fastapi.testclient import TestClient
from PIL import Image
from app.main import app

client = TestClient(app)

def account(email):
    r=client.post('/api/v1/auth/register',json={'email':email,'password':'test-password','name':'Test'})
    assert r.status_code == 200, r.text
    return {'Authorization':'Bearer '+r.json()['token']}

def test_end_to_end_snapshot_and_permissions():
    owner=account('owner@example.com'); other=account('other@example.com')
    values=dict(name='My fit',unit='in',fit='Comfortable',bust=36,waist=30,hip=39,shoulder=15,sleeve=22,length=42,approved=True)
    m=client.post('/api/v1/profiles',json=values,headers=owner).json()
    assert m['bust']==91.44 and m['unit']=='cm'
    design={'name':'Sage dress','garment':'Dress','accent_color':'#6b1f2a','notes':'Keep a <soft> finish & comfortable fit.'}
    d=client.post('/api/v1/designs',json=design,headers=owner).json(); id=d['id']
    assert client.get(f'/api/v1/designs/{id}/brief.pdf',headers=owner).status_code==409
    assert client.post(f'/api/v1/designs/{id}/confirm',json={'measurement_id':m['id'],'approved':True},headers=other).status_code==404
    confirmed=client.post(f'/api/v1/designs/{id}/confirm',json={'measurement_id':m['id'],'approved':True},headers=owner).json()
    assert confirmed['versions'][0]['measurements']['bust']==91.44
    assert confirmed['versions'][0]['garment']=='Dress'
    assert confirmed['versions'][0]['accent_color']=='#6b1f2a'
    client.post('/api/v1/profiles',json=dict(values,bust=38),headers=owner)
    client.patch(f'/api/v1/designs/{id}',json=dict(design,neckline='V-neck'),headers=owner)
    old=client.get(f'/api/v1/designs/{id}/brief.pdf?version=1',headers=owner)
    assert old.status_code==200 and old.content.startswith(b'%PDF')
    assert client.get(f'/api/v1/designs/{id}/brief.pdf',headers=other).status_code==404
    current=client.get('/api/v1/designs',headers=owner).json()[0]
    assert current['versions'][0]['neckline']=='Round' and current['versions'][0]['measurements']['bust']==91.44
    assert current['status']=='Draft'
    assert client.post(f'/api/v1/designs/{id}/feedback',json={'fit':'Just right'},headers=owner).status_code==200

def test_pdf_sketch_handles_all_supported_garment_types():
    from app.tailoring_pdf import garment_sketch
    for garment in ['Kameez','Kurti','Dress','Top','Other']:
        sketch=garment_sketch({'garment':garment,'sleeves':'Full','silhouette':'Flared','neckline':'Round','color':'#779988'})
        assert sketch is not None

def test_authentication_and_validation():
    assert client.get('/api/v1/profiles').status_code==401
    h=account('validation@example.com')
    assert client.post('/api/v1/auth/login',json={'email':'validation@example.com','password':'wrongpass'}).status_code==401
    assert client.post('/api/v1/auth/login',json={'email':'validation@example.com','password':'test-password'}).status_code==200
    assert client.post('/api/v1/profiles',headers=h,json={'name':'bad','bust':-5}).status_code==422
    assert client.post('/api/v1/designs',headers=h,json={'name':'bad','neckline':'invented'}).status_code==422
    assert client.get('/api/v1/designs',headers=h).json()==[]
    assert client.post('/api/v1/session/logout',headers=h).status_code==200
    assert client.get('/api/v1/designs',headers=h).status_code==401

def test_private_upload_validation():
    h=account('photos@example.com'); other=account('photo-other@example.com')
    assert client.post('/api/v1/inspirations',headers=h,files={'file':('fake.jpg',b'not an image','image/jpeg')}).status_code==422
    b=io.BytesIO(); Image.new('RGB',(40,40),'green').save(b,'PNG')
    r=client.post('/api/v1/inspirations',headers=h,files={'file':('real.png',b.getvalue(),'image/png')})
    assert r.status_code==200
    path=f'/api/v1/inspirations/{r.json()["id"]}/image'
    assert client.get(path,headers=h).headers['content-type']=='image/jpeg'
    assert client.get(path,headers=other).status_code==404

def test_simulated_sms_consent_and_idempotency():
    h=account('sms@example.com')
    m=client.post('/api/v1/profiles',headers=h,json=dict(name='Fit',bust=90,waist=75,hip=100,shoulder=38,sleeve=50,length=105,approved=True)).json()
    d=client.post('/api/v1/designs',headers=h,json={'name':'SMS test'}).json()['id']
    client.post(f'/api/v1/designs/{d}/confirm',headers=h,json={'measurement_id':m['id'],'approved':True})
    payload={'phone':'+8801712345678','consent':True,'request_id':'stable-request-123'}
    a=client.post(f'/api/v1/designs/{d}/share',headers=h,json=payload)
    b=client.post(f'/api/v1/designs/{d}/share',headers=h,json=payload)
    assert a.status_code==200 and a.json()['id']==b.json()['id']
    assert a.json()['status']=='Simulated — no SMS sent'
    assert client.post(f'/api/v1/designs/{d}/share',headers=h,json=dict(payload,consent=False)).status_code==422
    assert len(client.get('/api/v1/notifications',headers=h).json())==1
