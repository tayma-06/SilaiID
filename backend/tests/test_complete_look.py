"""Board contracts with existing-record fixtures, not AI/beauty inference evidence."""
import hashlib
import json
import secrets
from pathlib import Path

from fastapi.testclient import TestClient
from sqlmodel import Session

from app.main import app, engine, Record, UPLOADS, put
from test_beauty import photo_bytes, look_body

client=TestClient(app)


def account():
    value=client.post('/api/v1/auth/register',json={'email':secrets.token_hex(8)+'@example.test','password':'long-enough-password'}).json()
    headers={'Authorization':'Bearer '+value['token']}
    # owner is the server-side user identifier, never accepted by the board API.
    with Session(engine) as session:
        from sqlmodel import select
        session_record=session.exec(select(Record).where(Record.kind=='session')).all()[-1]
        owner=session_record.owner
    return headers,owner


def inputs():
    h,owner=account()
    source=client.post('/api/v1/inspirations',headers=h,files={'file':('fixture.png',photo_bytes(),'image/png')}).json()
    design=client.post('/api/v1/designs',headers=h,json={'name':'Saved garment','inspiration_id':source['id'],'color':'#779988'}).json()
    profile=client.post('/api/v1/profiles',headers=h,json={'name':'Fit','bust':90,'waist':75,'hip':100,'shoulder':38,'sleeve':50,'length':105,'approved':True}).json()
    client.post(f"/api/v1/designs/{design['id']}/confirm",headers=h,json={'measurement_id':profile['id'],'approved':True})
    photo=client.post('/api/v1/beauty/photos',headers=h,files={'file':('fixture.png',photo_bytes(),'image/png')}).json()
    beauty=client.post('/api/v1/beauty/looks',headers=h,json=look_body(photo['id'])).json()
    palette={'subtype':'Light Spring','family':'Spring','colors':[{'name':'Peach','hex':'#FFCBa4'}],'favorites':[{'name':'Peach','hex':'#FFCBa4'}],'acknowledgement':True}
    assert client.put('/api/v1/color/profile',headers=h,json=palette).status_code==200
    body={'name':'Dinner look','design_id':design['id'],'design_version':1,'beauty_look_id':beauty['id'],'palette_action':'current','occasion':'Dinner','notes':'Personal choice','accessories':{'bag':{'enabled':True,'family':'Peach','hex':'#FFCBa4'}}}
    return h,owner,source,design,photo,beauty,body


def test_crud_snapshot_stability_and_no_private_file_copy():
    h,owner,source,design,photo,beauty,body=inputs()
    before={str(p) for p in UPLOADS.rglob('*') if p.is_file()}
    response=client.post('/api/v1/complete-looks',headers=h,json=body);assert response.status_code==201,response.text
    look=response.json();assert look['availability']['outfit'] and look['availability']['makeup']
    assert look['palette_snapshot']['subtype']=='Light Spring'
    assert {str(p) for p in UPLOADS.rglob('*') if p.is_file()}==before
    client.patch('/api/v1/designs/'+design['id'],headers=h,json={'name':'Changed draft','color':'#111111'})
    client.delete('/api/v1/color/profile',headers=h)
    edited=client.put('/api/v1/complete-looks/'+look['id'],headers=h,json=dict(body,palette_action='keep',notes='Updated',accessories={'bag':{'enabled':True,'family':'Ink','hex':'#112233'}})).json()
    assert edited['design_snapshot']['color']=='#779988'
    assert edited['palette_snapshot']==look['palette_snapshot']
    assert edited['created']==look['created'] and edited['notes']=='Updated'
    assert edited['accessories']['bag']['hex']=='#112233'
    assert client.get('/api/v1/complete-looks/'+look['id'],headers=h).json()['id']==look['id']
    duplicate=client.post(f"/api/v1/complete-looks/{look['id']}/duplicate",headers=h).json()
    assert duplicate['id']!=look['id'] and duplicate['design_snapshot']==look['design_snapshot']
    assert client.delete('/api/v1/complete-looks/'+look['id'],headers=h).status_code==200
    assert client.get('/api/v1/complete-looks/'+look['id'],headers=h).status_code==404
    assert client.get(f"/api/v1/beauty/looks/{beauty['id']}/image",headers=h).status_code==200


def test_ownership_invalid_references_and_deleted_sources():
    h,owner,source,design,photo,beauty,body=inputs();other,_=account()
    assert client.post('/api/v1/complete-looks',headers=other,json=body).status_code==404
    other_design=client.post('/api/v1/designs',headers=other,json={'name':'Other owned design'}).json()
    assert client.post('/api/v1/complete-looks',headers=other,json=dict(body,design_id=other_design['id'],design_version=0)).status_code==404
    assert client.post('/api/v1/complete-looks',headers=h,json=dict(body,image_url='https://invalid.test/photo')).status_code==422
    assert client.post('/api/v1/complete-looks',headers=h,json=dict(body,design_version=99)).status_code==422
    look=client.post('/api/v1/complete-looks',headers=h,json=body).json()
    for suffix in ['', '/media/outfit','/media/makeup']:
        assert client.get('/api/v1/complete-looks/'+look['id']+suffix,headers=other).status_code==404
    assert client.put('/api/v1/complete-looks/'+look['id'],headers=other,json=body).status_code==404
    assert client.delete('/api/v1/complete-looks/'+look['id'],headers=other).status_code==404
    assert client.post('/api/v1/complete-looks/'+look['id']+'/duplicate',headers=other).status_code==404
    client.delete('/api/v1/beauty/looks/'+beauty['id'],headers=h)
    (UPLOADS/source['key']).unlink()
    opened=client.get('/api/v1/complete-looks/'+look['id'],headers=h).json()
    assert not opened['availability']['outfit'] and not opened['availability']['makeup']
    assert client.get('/api/v1/complete-looks/'+look['id']+'/media/outfit',headers=h).status_code==404
    assert client.get('/api/v1/complete-looks/'+look['id']+'/media/makeup',headers=h).status_code==404
    assert client.put('/api/v1/complete-looks/'+look['id'],headers=h,json=dict(body,palette_action='keep',notes='Retain broken links safely')).status_code==200


def test_tryon_must_match_exact_garment_and_actual_verified_file():
    h,owner,source,design,photo,beauty,body=inputs()
    folder=app.state.tryon_jobs.root/secrets.token_hex(16);folder.mkdir()
    path=folder/'result.png';path.write_bytes(photo_bytes())
    # Explicit route-contract fixture, never presented as live inference evidence.
    job=put(owner,'tryon_job',{'design_id':design['id'],'source_image_id':source['id'],'experiment_id':folder.name,'status':'succeeded','real_inference':True,'output_sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'mode':'original'})
    response=client.post('/api/v1/complete-looks',headers=h,json=dict(body,tryon_job_id=job['id']))
    assert response.status_code==201,response.text
    look=response.json();assert look['availability']['tryon']
    assert client.get('/api/v1/complete-looks/'+look['id']+'/media/tryon',headers=h).status_code==200
    path.write_bytes(b'changed')
    assert client.get('/api/v1/complete-looks/'+look['id']+'/media/tryon',headers=h).status_code==404
    assert client.post('/api/v1/complete-looks',headers=h,json=dict(body,tryon_job_id=job['id'])).status_code==422
    other,_=account()
    assert client.get('/api/v1/complete-looks/options',headers=other).json()['tryons']==[]
