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
    assert 'photo_estimates' not in m
    assert 'photo_estimates' not in d['finished_dimensions'] and 'shoulder' not in d['finished_dimensions']
    client.patch('/api/v1/designs/'+d['id'],headers=h,json=dict(design,construction={'closure':'Buttons'}))
    pdf=client.get(f"/api/v1/designs/{d['id']}/brief.pdf?version=1",headers=h)
    assert pdf.status_code==200
    with pymupdf.open(stream=pdf.content,filetype='pdf') as document:
        assert len(document)==2
        text=''.join(page.get_text() for page in document)
        assert all(value in text for value in ['Visual Design Sheet','Measurements & Construction','Square','Side zip','98.0 cm','90.0 cm','Back seam'])
        assert 'Buttons' not in text and 'not a fitting guarantee' in ' '.join(text.split())
        assert 'photo estimate' not in text.lower() and 'Shoulder seam to seam' not in text
    assert client.get(f"/api/v1/designs/{d['id']}/brief.pdf?version=0",headers=h).status_code==404
    assert client.post('/api/v1/designs',headers=h,json={'name':'Invalid','finished_dimensions':{'bust':-1}}).status_code==422


def test_photo_estimates_follow_their_source_in_the_confirmed_pdf():
    account = client.post('/api/v1/auth/register', json=dict(email=secrets.token_hex(8)+'@example.test', password='test-password')).json()
    h = {'Authorization': 'Bearer ' + account['token']}
    profile = dict(name='Fit', bust=90, waist=75, hip=100, shoulder=38, sleeve=50, length=105, approved=True)
    for invalid in (['height'], ['bust', 'bust']):
        assert client.post('/api/v1/profiles', headers=h, json=dict(profile, photo_estimates=invalid)).status_code == 422
    m = client.post('/api/v1/profiles', headers=h, json=dict(profile, photo_estimates=['bust', 'sleeve', 'length'])).json()
    for invalid in (dict(photo_estimates=['bust']), dict(shoulder=151), dict(photo_estimates=['height'])):
        assert client.post('/api/v1/designs', headers=h, json=dict(name='Invalid', finished_dimensions=invalid)).status_code == 422
    finished = dict(bust=98, waist=85, shoulder=40, length=106, photo_estimates=['waist', 'shoulder'])
    d = client.post('/api/v1/designs', headers=h, json=dict(name='Kurti', finished_dimensions=finished)).json()
    path = '/api/v1/designs/' + d['id']
    confirmed = client.post(path+'/confirm', headers=h, json=dict(measurement_id=m['id'], approved=True)).json()['versions'][0]
    assert confirmed['measurements']['photo_estimates'] == ['bust', 'sleeve', 'length']
    assert confirmed['finished_dimensions']['photo_estimates'] == ['waist', 'shoulder']
    edited = client.patch(path, headers=h, json=dict(name='Edited', finished_dimensions=dict(photo_estimates=[]))).json()
    assert 'photo_estimates' not in edited['finished_dimensions']
    pdf = client.get(path+'/brief.pdf?version=1', headers=h)
    with pymupdf.open(stream=pdf.content, filetype='pdf') as document:
        text = ' '.join(' '.join(page.get_text() for page in document).split())
        assert 'Shoulder seam to seam' in text
        assert 'Verify each photo estimate with a measuring tape before cutting fabric.' in text
        assert text.count('Photo estimate') == 4
        for value in (90, 85, 40, 50):
            assert f'{value}.0 cm - Photo estimate' in text
        assert '106.0 cm - customer-specified' in text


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
