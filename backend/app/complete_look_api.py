"""Private styling boards referencing existing owned media; no rendering/inference."""
import hashlib
import json
from datetime import datetime, timezone
from typing import Literal

from fastapi import HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field, StrictBool
from sqlmodel import Session, select

from .color_api import ColorPreference, public as palette_public


class Accessory(BaseModel):
    model_config = ConfigDict(extra='forbid')
    enabled: StrictBool = True
    family: str = Field(min_length=1, max_length=60)
    hex: str = Field(pattern=r'^#[0-9a-fA-F]{6}$')


class CompleteLookRequest(BaseModel):
    model_config = ConfigDict(extra='forbid')
    name: str = Field(min_length=1, max_length=100)
    design_id: str = Field(min_length=1, max_length=64)
    design_version: int = Field(default=0, ge=0)
    beauty_look_id: str | None = Field(default=None, max_length=64)
    tryon_job_id: str | None = Field(default=None, max_length=64)
    palette_action: Literal['keep','current','none'] = 'keep'
    accessories: dict[Literal['bag','shoes','jewelry','scarf','glasses'], Accessory] = Field(default_factory=dict)
    occasion: str = Field(default='', max_length=100)
    notes: str = Field(default='', max_length=2000)


def now():return datetime.now(timezone.utc).isoformat()


def install_complete_look_routes(app, Owner, get, put, listing, engine, Record, uploads):
    keys=['name','garment','neckline','sleeves','silhouette','color','fabric','pattern','inspiration_id']

    def owned(owner, kind, identifier):
        if not identifier:return None
        try:return get(owner,kind,identifier)
        except HTTPException:return None

    def safe_file(root,key):
        if not isinstance(key,str) or not key or '/' in key or '\\' in key:return None
        path=(root/key).resolve()
        return path if path.parent==root.resolve() and path.is_file() else None

    def design_snapshot(owner,identifier,version):
        design=get(owner,'design',identifier)
        if version>len(design['versions']):raise HTTPException(422,'Design version does not exist')
        source=design['versions'][version-1] if version else design
        return {**{key:source.get(key) for key in keys},'version':version,
                'revision':source.get('confirmed') if version else design.get('updated',design.get('created'))}

    def media(record,owner,role):
        snapshot=record['design_snapshot']
        if role=='outfit':
            if not owned(owner,'design',record['design_id']):return None
            source=owned(owner,'inspiration',snapshot.get('inspiration_id'))
            return safe_file(uploads,source['key']) if source else None
        if role=='makeup':
            look=owned(owner,'beauty_look',record.get('beauty_look_id'))
            if not look or not owned(owner,'beauty_photo',look.get('photo_id')):return None
            return safe_file(uploads/'beauty/previews',look.get('preview_key'))
        job=owned(owner,'tryon_job',record.get('tryon_job_id'))
        if not job or job.get('status')!='succeeded' or not job.get('real_inference'):return None
        if job.get('design_id')!=record['design_id'] or job.get('source_image_id')!=snapshot.get('inspiration_id'):return None
        try:path=app.state.tryon_jobs.path(job['experiment_id'])/'result.png'
        except (ValueError,KeyError):return None
        if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest()!=job.get('output_sha256'):return None
        return path

    def present(record,owner):
        value=dict(record)
        value['availability']={role:media(record,owner,role) is not None for role in ['outfit','makeup','tryon']}
        value['design_available']=owned(owner,'design',record['design_id']) is not None
        value['beauty_available']=owned(owner,'beauty_look',record.get('beauty_look_id')) is not None
        value['media']={role:f"/complete-looks/{record['id']}/media/{role}" if available else None for role,available in value['availability'].items()}
        return value

    def build(owner,body,previous=None):
        old=previous or {}
        same=old.get('design_id')==body.design_id and old.get('design_version')==body.design_version
        snapshot=old['design_snapshot'] if same else design_snapshot(owner,body.design_id,body.design_version)
        for kind,identifier,field in [('beauty_look',body.beauty_look_id,'beauty_look_id'),('tryon_job',body.tryon_job_id,'tryon_job_id')]:
            # A retained deleted reference stays visibly unavailable, never replaced.
            if identifier and (identifier!=old.get(field) or not same):get(owner,kind,identifier)
        value={**body.model_dump(exclude={'palette_action'}),'design_snapshot':snapshot,
               'palette_snapshot':old.get('palette_snapshot'),'created':old.get('created',now()),'updated':now(),
               'representation':'Combined styling board; not a generated full-body beauty try-on.'}
        if body.palette_action=='current':
            with Session(engine) as session:
                palette=session.exec(select(ColorPreference).where(ColorPreference.owner==owner)).first()
                if not palette:raise HTTPException(409,'Save personal color preferences first, or choose no palette.')
                value['palette_snapshot']=palette_public(palette)
        elif body.palette_action=='none':value['palette_snapshot']=None
        if body.tryon_job_id and (body.tryon_job_id!=old.get('tryon_job_id') or not same) and not media(value,owner,'tryon'):
            raise HTTPException(422,'Select a genuine available try-on of this exact original garment.')
        if body.beauty_look_id and body.beauty_look_id!=old.get('beauty_look_id') and not media(value,owner,'makeup'):
            raise HTTPException(422,'The selected makeup preview is unavailable.')
        return value

    @app.get('/api/v1/complete-looks/options')
    def options(owner: Owner):
        designs=[]
        for design in listing(owner,'design'):
            versions=[]
            for number in range(len(design['versions'])+1):
                snapshot=design_snapshot(owner,design['id'],number)
                source=owned(owner,'inspiration',snapshot.get('inspiration_id'))
                path=safe_file(uploads,source['key']) if source else None
                versions.append({'version':number,'snapshot':snapshot,'image':f"/inspirations/{source['id']}/image" if path else None})
            designs.append({'id':design['id'],'name':design['name'],'versions':versions})
        beauty=[]
        for look in listing(owner,'beauty_look'):
            path=safe_file(uploads/'beauty/previews',look.get('preview_key'))
            beauty.append({'id':look['id'],'name':look['name'],'available':bool(path),'image':f"/beauty/looks/{look['id']}/image" if path else None})
        tryons=[]
        for job in listing(owner,'tryon_job'):
            if job.get('status')=='succeeded' and job.get('real_inference'):
                candidate={'design_id':job['design_id'],'design_snapshot':{'inspiration_id':job.get('source_image_id')},'tryon_job_id':job['id']}
                if media(candidate,owner,'tryon'):
                    tryons.append({'id':job['id'],'design_id':job['design_id'],'source_image_id':job.get('source_image_id'),'name':job.get('design_name','Try-on'),'mode':job.get('mode'),'image':f"/try-on/jobs/{job['id']}/result"})
        with Session(engine) as session:
            palette=session.exec(select(ColorPreference).where(ColorPreference.owner==owner)).first()
            return {'designs':designs,'beauty_looks':beauty,'tryons':tryons,'palette':palette_public(palette) if palette else None}

    @app.get('/api/v1/complete-looks')
    def all_looks(owner: Owner):
        return [present(item,owner) for item in sorted(listing(owner,'complete_look'),key=lambda item:item['updated'],reverse=True)]

    @app.post('/api/v1/complete-looks',status_code=201)
    def create(body: CompleteLookRequest,owner: Owner):return present(put(owner,'complete_look',build(owner,body)),owner)

    @app.get('/api/v1/complete-looks/{id}')
    def detail(id: str,owner: Owner):return present(get(owner,'complete_look',id),owner)

    @app.put('/api/v1/complete-looks/{id}')
    def update(id: str,body: CompleteLookRequest,owner: Owner):
        previous=get(owner,'complete_look',id)
        return present(put(owner,'complete_look',build(owner,body,previous),id),owner)

    @app.post('/api/v1/complete-looks/{id}/duplicate',status_code=201)
    def duplicate(id: str,owner: Owner):
        value=get(owner,'complete_look',id);value.pop('id')
        value.update(name=(value['name'][:93]+' (copy)'),created=now(),updated=now())
        return present(put(owner,'complete_look',value),owner)

    @app.delete('/api/v1/complete-looks/{id}')
    def delete(id: str,owner: Owner):
        get(owner,'complete_look',id)
        with Session(engine) as session:
            record=session.get(Record,id)
            if not record or record.owner!=owner or record.kind!='complete_look':raise HTTPException(404,'Record not found')
            session.delete(record);session.commit()
        return {'status':'deleted','source_media_deleted':False}

    @app.get('/api/v1/complete-looks/{id}/media/{role}')
    def image(id: str,role: Literal['outfit','makeup','tryon'],owner: Owner):
        path=media(get(owner,'complete_look',id),owner,role)
        if not path:raise HTTPException(404,'Linked image was deleted or is unavailable')
        return Response(path.read_bytes(),media_type='image/jpeg' if role=='outfit' else 'image/png',headers={'Cache-Control':'private, no-store'})
