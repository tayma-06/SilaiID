"""Create a NEW local QA account using permitted samples and an existing real result.

No GPU inference, external HTTP, mocked preview, or existing user edits. The only
extra image copies are public QA fixtures, documenting reuse for browser tests.
"""
import hashlib
import json
import secrets
import sys
from pathlib import Path

import httpx

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'backend'))


def main():
    import sqlite3
    with sqlite3.connect(ROOT/'backend/silaiid.db') as db:
        pending=[json.loads(row[0]) for row in db.execute("SELECT payload FROM record WHERE kind IN ('ai_job','tryon_job')")]
        if any(row.get('status') in ('queued','running') for row in pending):
            raise RuntimeError('Wait for existing analysis/try-on jobs before preparing QA records.')
    from app.main import Record, engine, UPLOADS, app
    from sqlmodel import Session
    from app.tryon_api import now
    report=json.loads((ROOT/'tmp/b3-playwright/evidence.json').read_text(encoding='utf-8'))
    result=ROOT/'tmp/b3-playwright/downloaded-result.png'
    if hashlib.sha256(result.read_bytes()).hexdigest()!=report['sha256'] or not report['real_inference']:
        raise RuntimeError('A verified existing permissioned real result is required; no placeholder is created.')
    permissions=json.loads((ROOT/'data/evaluation/sources.json').read_text(encoding='utf-8'))
    for number in ['03','06','09']:
        source=next(item for item in permissions if item['id']=='commons-'+number)
        if hashlib.sha256((ROOT/'data/evaluation'/source['file']).read_bytes()).hexdigest()!=source['sha256']:
            raise RuntimeError('Permissioned sample hash mismatch')
    owner='b4-qa-'+secrets.token_hex(6)+'@example.test'
    with httpx.Client(base_url='http://127.0.0.1:8000',timeout=30) as client:
        def request(method,path,**kwargs):
            response=client.request(method,'/api/v1'+path,**kwargs);response.raise_for_status();return response.json()
        account=request('POST','/auth/register',json={'name':'B4 permissioned QA','email':owner,'password':secrets.token_urlsafe(24)})
        client.headers['Authorization']='Bearer '+account['token']
        source=request('POST','/inspirations',files={'file':('commons-03.jpg',(ROOT/'data/evaluation/images/commons-03.jpg').read_bytes(),'image/jpeg')})
        design=request('POST','/designs',json={'name':'Permissioned patterned garment','inspiration_id':source['id'],'color':'#40584d','neckline':'Square'})
        profile=request('POST','/profiles',json={'name':'QA fit','bust':90,'waist':75,'hip':100,'shoulder':38,'sleeve':50,'length':105,'approved':True})
        request('POST',f"/designs/{design['id']}/confirm",json={'measurement_id':profile['id'],'approved':True})
        request('PUT','/color/profile',json={'subtype':'Warm Autumn','family':'Autumn','colors':[{'name':'Sage','hex':'#a6b7a5'},{'name':'Rose','hex':'#cfaaa1'},{'name':'Soft gold','hex':'#d7be85'}],'favorites':[{'name':'Sage','hex':'#a6b7a5'}],'acknowledgement':True})
        photo=request('POST','/try-on/photos',files={'file':('commons-09.jpg',(ROOT/'data/evaluation/images/commons-09.jpg').read_bytes(),'image/jpeg')})
    identifier=secrets.token_hex(16);folder=app.state.tryon_jobs.path(identifier);folder.mkdir()
    # Public permissioned QA copies only; never an arbitrary private media copy.
    from PIL import Image
    for name,path in [('person',UPLOADS/'tryon/persons'/photo['key']),('garment',UPLOADS/source['key'])]:
        with Image.open(path) as image:image.save(folder/(name+'.png'))
    (folder/'result.png').write_bytes(result.read_bytes())
    value={'experiment_id':identifier,'design_id':design['id'],'design_name':'Existing real output (QA reuse)','source_image_id':source['id'],'mode':'original','person_photo_id':photo['id'],'status':'succeeded','phase':'complete','progress':100,'real_inference':True,'saved':True,'output_sha256':report['sha256'],'report':report['report'],'created':now(),'updated':now(),'qa_provenance':'Reused existing public Commons 09 + 03 output; no new inference.'}
    (folder/'state.json').write_text(json.dumps(dict(id=identifier,**value)))
    # B3 uses an explicit 32-character experiment/record identifier.
    with Session(engine) as session:
        session.add(Record(id=identifier,owner=owner,kind='tryon_job',payload=json.dumps(value)))
        session.commit()
    out=ROOT/'tmp/b4-qa';out.mkdir(exist_ok=True)
    (out/'session.json').write_text(json.dumps({'token':account['token'],'name':account['name'],'design_id':design['id'],'tryon_id':identifier}))
    print('Created isolated QA account and references to permissioned inputs. No GPU inference ran.')


if __name__=='__main__':main()
