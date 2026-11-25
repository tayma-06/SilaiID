"""Real PDF and immutable construction data checks; no mocked renderer."""
import io
import secrets
import pymupdf
from fastapi.testclient import TestClient
from app.main import app

client=TestClient(app)

def test_two_page_specification_preserves_reference_and_construction_snapshot():
    account=client.post('/api/v1/auth/register',json=dict(email=secrets.token_hex(8)+'@example.test',password='test-password')).json()
    h={'Authorization':'Bearer '+account['token']}
    m=client.post('/api/v1/profiles',headers=h,json=dict(name='Fit',bust=90,waist=75,hip=100,shoulder=38,sleeve=50,length=105,fit='Loose',approved=True)).json()
    design=dict(name='Square-neck design',neckline='Square',construction=dict(front_details='Front pleat',back_details='Back seam',closure='Side zip',lining='Cotton lining',pockets='Two side pockets'),finished_dimensions=dict(bust=98))
    d=client.post('/api/v1/designs',headers=h,json=design).json()
    confirmed=client.post(f"/api/v1/designs/{d['id']}/confirm",headers=h,json={'measurement_id':m['id'],'approved':True}).json()
    assert confirmed['versions'][0]['construction']['closure']=='Side zip'
    client.patch('/api/v1/designs/'+d['id'],headers=h,json=dict(design,construction={'closure':'Buttons'}))
    pdf=client.get(f"/api/v1/designs/{d['id']}/brief.pdf?version=1",headers=h)
    assert pdf.status_code==200
    with pymupdf.open(stream=pdf.content,filetype='pdf') as document:
        assert len(document)==2
        text=''.join(page.get_text() for page in document)
        assert all(value in text for value in ['Visual Design Sheet','Measurements & Construction','Square','Side zip','98.0 cm','90.0 cm','Back seam'])
        assert 'Buttons' not in text and 'not a fitting guarantee' in ' '.join(text.split())
    assert client.get(f"/api/v1/designs/{d['id']}/brief.pdf?version=0",headers=h).status_code==404
    assert client.post('/api/v1/designs',headers=h,json={'name':'Invalid','finished_dimensions':{'bust':-1}}).status_code==422


def test_avatar_snapshots_are_private_and_require_owned_measurements():
    def login():
        account=client.post('/api/v1/auth/register',json=dict(email=secrets.token_hex(8)+'@example.test',password='test-password')).json()
        return {'Authorization':'Bearer '+account['token']}
    owner,other=login(),login()
    profile=client.post('/api/v1/profiles',headers=owner,json=dict(name='Avatar fit',bust=90,waist=75,hip=100,shoulder=38,sleeve=50,length=105,fit='Regular',approved=True)).json()
    settings=dict(measurement_id=profile['id'],height_cm=165,view='side',base='neutral')
    assert client.post('/api/v1/avatars',headers=other,json=settings).status_code==404
    response=client.post('/api/v1/avatars',headers=owner,json=settings)
    assert response.status_code==200
    avatar=response.json()
    assert avatar['measurements']['bust']==90
    assert avatar['view']=='side' and 'Not a fitting guarantee' in avatar['visualization']
    assert client.get('/api/v1/avatars',headers=other).json()==[]
    assert client.get('/api/v1/avatars',headers=owner).json()[-1]==avatar
    assert client.post('/api/v1/avatars',headers=owner,json=dict(settings,height_cm=0)).status_code==422
