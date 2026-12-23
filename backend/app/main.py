import hashlib
import io
import json
import os
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Annotated, Literal
from xml.sax.saxutils import escape

from . import config

from fastapi import Depends, FastAPI, HTTPException, UploadFile, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel, Field, model_validator
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from sqlmodel import SQLModel, Session, create_engine, select, Field as SQLField
from .garment_details import GarmentDetails
from .vision import get_vision_provider
from .applink import get_sms_provider
from .vision_api import install_vision_routes
from .tailoring_api import install_tailoring_routes
from .applink_channels_api import install_channel_routes
from .subscription_api import install_subscription_routes
from .subscription_lifecycle import install_subscription_lifecycle
from .customer_updates import install_customer_updates
from .subscription_webhook import install_subscription_webhook
from .beauty_api import install_beauty_routes
from .color_api import ColorPreference, install_color_routes
from .tryon_api import install_tryon_routes
from .complete_look_api import install_complete_look_routes
from .migrations import upgrade_color_preferences
from .tailoring_pdf import build_specification

ROOT = Path(__file__).resolve().parents[1]

def database_url():
    raw = os.getenv('DATABASE_URL', f'sqlite:///{ROOT / "silaiid.db"}')
    for prefix in ('postgres://', 'postgresql://'):
        if raw.startswith(prefix):
            return 'postgresql+psycopg://' + raw[len(prefix):]
    return raw

DATABASE_URL = database_url()
engine = create_engine(DATABASE_URL, connect_args={} if DATABASE_URL.startswith('postgresql') else {'check_same_thread': False})
UPLOADS = Path(os.getenv('UPLOAD_DIR', str(ROOT / 'uploads')))
UPLOADS.mkdir(parents=True, exist_ok=True)

class Record(SQLModel, table=True):
    id: str = SQLField(default_factory=lambda: secrets.token_hex(12), primary_key=True)
    owner: str = SQLField(index=True)
    kind: str = SQLField(index=True)
    payload: str

SQLModel.metadata.create_all(engine)
upgrade_color_preferences(engine)
app = FastAPI(title='SilaiID API', version='0.1.0')
_cors_origins = [origin.strip() for origin in os.getenv('CORS_ORIGINS', '').split(',') if origin.strip()]
app.add_middleware(CORSMiddleware, allow_origins=_cors_origins or ['*'], allow_credentials=False,
                   allow_methods=['*'], allow_headers=['*'])

def put(owner, kind, data, id=None):
    with Session(engine) as s:
        r = s.get(Record, id) if id else None
        if r:
            if r.owner != owner or r.kind != kind: raise HTTPException(404, 'Record not found')
            r.payload = json.dumps(data)
        else: r = Record(owner=owner, kind=kind, payload=json.dumps(data))
        s.add(r); s.commit(); s.refresh(r)
        return dict(id=r.id, **data)

def get(owner, kind, id):
    with Session(engine) as s:
        r = s.get(Record, id)
        if not r or r.owner != owner or r.kind != kind: raise HTTPException(404, 'Record not found')
        return dict(id=r.id, **json.loads(r.payload))

def listing(owner, kind):
    with Session(engine) as s:
        return [dict(id=r.id, **json.loads(r.payload)) for r in s.exec(select(Record).where(Record.owner == owner, Record.kind == kind)).all()]

def user(authorization: Annotated[str | None, Header()] = None):
    token = (authorization or '').removeprefix('Bearer ')
    with Session(engine) as s:
        r = s.get(Record, hashlib.sha256(token.encode()).hexdigest())
        if not r or r.kind != 'session' or json.loads(r.payload)['expires'] < datetime.now(timezone.utc).isoformat(): raise HTTPException(401, 'Please sign in')
        return r.owner

Owner = Annotated[str, Depends(user)]

class Credentials(BaseModel):
    email: str = Field(min_length=5, max_length=254, pattern=r'^[^\s@]+@[^\s@]+\.[^\s@]+$')
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(default='My studio', min_length=1, max_length=80)

@app.post('/api/v1/auth/{action}')
def auth(action: Literal['register', 'login'], body: Credentials):
    email = body.email.lower().strip()
    with Session(engine) as s:
        account = s.exec(select(Record).where(Record.kind == 'user', Record.owner == email)).first()
        if action == 'register':
            if account: raise HTTPException(409, 'An account already exists')
            salt = secrets.token_hex(16)
            hashed = hashlib.scrypt(body.password.encode(), salt=salt.encode(), n=16384, r=8, p=1).hex()
            account = Record(owner=email, kind='user', payload=json.dumps(dict(name=body.name, salt=salt, password=hashed)))
            s.add(account); s.commit()
        else:
            if not account: raise HTTPException(401, 'Invalid email or password')
            data = json.loads(account.payload)
            hashed = hashlib.scrypt(body.password.encode(), salt=data['salt'].encode(), n=16384, r=8, p=1).hex()
            if not secrets.compare_digest(hashed, data['password']): raise HTTPException(401, 'Invalid email or password')
        token = secrets.token_urlsafe(32)
        s.add(Record(id=hashlib.sha256(token.encode()).hexdigest(), owner=email, kind='session', payload=json.dumps({'expires': (datetime.now(timezone.utc)+timedelta(days=7)).isoformat()})))
        s.commit()
        return {'token': token, 'name': json.loads(account.payload)['name']}

@app.get('/api/v1/health')
def health():
    # Public endpoint: report readiness flags only, never which secrets are missing.
    sms = get_sms_provider().status()
    return {'status': 'ok', 'ai_provider': get_vision_provider().status().provider,
            'sms_provider': sms['provider'], 'sms_configured': sms['configured'], 'sms_enabled': sms['enabled']}

@app.post('/api/v1/session/logout')
def logout(owner: Owner, authorization: Annotated[str, Header()]):
    key = hashlib.sha256(authorization.removeprefix('Bearer ').encode()).hexdigest()
    with Session(engine) as s:
        r = s.get(Record, key)
        if r and r.owner == owner:
            s.delete(r); s.commit()
    return {'status': 'signed out'}

class Dimensions(BaseModel):
    photo_estimates: list[Literal['bust', 'waist', 'hip', 'shoulder', 'sleeve', 'length']] = Field(
        default_factory=list, max_length=6, exclude_if=lambda fields: not fields)

    @model_validator(mode='after')
    def check_photo_estimates(self):
        if len(self.photo_estimates) != len(set(self.photo_estimates)):
            raise ValueError('List each photo estimate only once')
        if any(getattr(self, key) is None for key in self.photo_estimates):
            raise ValueError('Each photo estimate needs a measurement value')
        return self

class Measurements(Dimensions):
    name: str = Field(min_length=1, max_length=80)
    unit: Literal['cm', 'in'] = 'cm'
    fit: Literal['Fitted', 'Regular', 'Comfortable', 'Loose', 'Relaxed'] = 'Comfortable'
    bust: float = Field(gt=0, le=300)
    waist: float = Field(gt=0, le=300)
    hip: float = Field(gt=0, le=300)
    shoulder: float = Field(gt=0, le=150)
    sleeve: float = Field(gt=0, le=150)
    length: float = Field(gt=0, le=250)
    approved: Literal[True]

@app.get('/api/v1/profiles')
def profiles(owner: Owner): return listing(owner, 'measurement')

@app.post('/api/v1/profiles')
def measurement(body: Measurements, owner: Owner):
    data = body.model_dump(); factor = 2.54 if body.unit == 'in' else 1
    for key in ['bust', 'waist', 'hip', 'shoulder', 'sleeve', 'length']:
        data[key] = round(data[key]*factor, 2)
        maximum = 150 if key in ['shoulder', 'sleeve'] else 250 if key == 'length' else 300
        if not 0 < data[key] <= maximum: raise HTTPException(422, f'{key.title()} must be between 0 and {maximum} cm after unit conversion')
    data.update(unit='cm', version=len(listing(owner, 'measurement'))+1, created=datetime.now(timezone.utc).isoformat())
    return put(owner, 'measurement', data)

@app.post('/api/v1/inspirations')
async def upload(file: UploadFile, owner: Owner):
    raw = await file.read(10*1024*1024+1)
    if len(raw) > 10*1024*1024: raise HTTPException(413, 'Image must be smaller than 10 MB')
    try:
        with Image.open(io.BytesIO(raw)) as im:
            if im.format not in ['JPEG', 'PNG', 'WEBP'] or im.width*im.height > 25_000_000: raise ValueError()
            im.load(); im = ImageOps.exif_transpose(im).convert('RGB'); im.thumbnail((1600,1600))
            key = secrets.token_hex(16)+'.jpg'; im.save(UPLOADS/key, quality=88)
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError): raise HTTPException(422, 'Choose a valid JPEG, PNG, or WebP image under 25 megapixels')
    return put(owner, 'inspiration', {'key': key, 'analysis': 'Not analyzed — image stays private until you request analysis'})

@app.get('/api/v1/inspirations/{id}/image')
def image(id: str, owner: Owner):
    path = UPLOADS/get(owner, 'inspiration', id)['key']
    if not path.is_file():
        raise HTTPException(404, 'This uploaded image is no longer available.')
    return Response(path.read_bytes(), media_type='image/jpeg')

class AvatarSettings(BaseModel):
    measurement_id: str
    height_cm: float = Field(gt=0, le=250)
    view: Literal['front','side','back'] = 'front'
    base: Literal['neutral','rounded'] = 'neutral'

@app.get('/api/v1/avatars')
def avatars(owner: Owner):
    return listing(owner,'avatar')

@app.post('/api/v1/avatars')
def save_avatar(body: AvatarSettings, owner: Owner):
    measurements=get(owner,'measurement',body.measurement_id)
    return put(owner,'avatar',dict(**body.model_dump(),measurements=measurements,
               visualization='Approximate proportions; estimated side/back shape. Not a fitting guarantee.',
               created=datetime.now(timezone.utc).isoformat()))

class Construction(BaseModel):
    front_details: str = Field(default='', max_length=500)
    back_details: str = Field(default='', max_length=500)
    closure: str = Field(default='', max_length=120)
    lining: str = Field(default='', max_length=120)
    pockets: str = Field(default='', max_length=120)
    sleeve_finish: str = Field(default='', max_length=120)
    embellishment_placement: str = Field(default='', max_length=300)
    garment_length_note: str = Field(default='', max_length=120)
    unresolved_questions: str = Field(default='', max_length=600)

class FinishedDimensions(Dimensions):
    bust: float | None = Field(default=None, gt=0, le=300)
    waist: float | None = Field(default=None, gt=0, le=300)
    hip: float | None = Field(default=None, gt=0, le=300)
    shoulder: float | None = Field(default=None, gt=0, le=150, exclude_if=lambda value: value is None)
    sleeve: float | None = Field(default=None, gt=0, le=150)
    length: float | None = Field(default=None, gt=0, le=250)

class Design(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    garment: Literal['Kameez', 'Kurti', 'Dress', 'Top', 'Other'] = 'Kameez'
    neckline: Literal['Round', 'V-neck', 'Square', 'Boat', 'Collar'] = 'Round'
    sleeves: Literal['Full', 'Three-quarter', 'Short', 'Sleeveless'] = 'Three-quarter'
    sleeve_style: Literal['Straight', 'Bell', 'Puff', 'Gathered', 'Flutter', 'Cape', 'Other', 'Unknown', 'Not visible'] = 'Unknown'
    decoration: list[Literal['embroidery','lace','print','plain','other','unknown','not_visible']] = Field(default_factory=list, max_length=7)
    silhouette: Literal['Straight', 'A-line', 'Flared'] = 'A-line'
    color: str = Field(default='#a6b7a5', pattern=r'^#[0-9a-fA-F]{6}$')
    accent_color: str | None = Field(default=None, pattern=r'^#[0-9a-fA-F]{6}$')
    details: GarmentDetails = Field(default_factory=GarmentDetails)
    print_colors: list[Annotated[str, Field(pattern=r'^#[0-9a-fA-F]{6}$')]] = Field(default_factory=list, max_length=5)
    fabric: str = Field(default='To confirm', max_length=100)
    pattern: Literal['Plain', 'Floral', 'Botanical', 'Geometric', 'Striped', 'Embroidery', 'Paisley', 'Checkered', 'Polka dot', 'Color blocked', 'Abstract', 'Other'] = 'Embroidery'
    notes: str = Field(default='', max_length=2000)
    inspiration_id: str | None = None
    analysis_review_id: str | None = None
    construction: Construction = Field(default_factory=Construction)
    finished_dimensions: FinishedDimensions = Field(default_factory=FinishedDimensions)

def validate_design_source(body, owner):
    if body.inspiration_id: get(owner, 'inspiration', body.inspiration_id)
    if body.analysis_review_id:
        review = get(owner, 'analysis_review', body.analysis_review_id)
        if review['inspiration_id'] != body.inspiration_id: raise HTTPException(422, 'Reviewed analysis must match the design inspiration')

@app.get('/api/v1/designs')
def designs(owner: Owner): return listing(owner, 'design')

@app.post('/api/v1/designs')
def create(body: Design, owner: Owner):
    validate_design_source(body, owner)
    return put(owner, 'design', dict(**body.model_dump(), status='Draft', versions=[], created=datetime.now(timezone.utc).isoformat(), updated=datetime.now(timezone.utc).isoformat()))

@app.patch('/api/v1/designs/{id}')
def edit(id: str, body: Design, owner: Owner):
    data = get(owner,'design',id); data.pop('id')
    validate_design_source(body, owner)
    data.update(body.model_dump(), status='Draft', updated=datetime.now(timezone.utc).isoformat())
    return put(owner, 'design', data, id)

class Confirm(BaseModel):
    measurement_id: str
    approved: Literal[True]

@app.post('/api/v1/designs/{id}/confirm')
def confirm(id: str, body: Confirm, owner: Owner):
    data=get(owner,'design',id); data.pop('id'); m=get(owner,'measurement',body.measurement_id)
    snapshot={k:v for k,v in data.items() if k not in ['versions','status']}
    data['versions'].append(dict(**snapshot, measurements=m, version=len(data['versions'])+1, confirmed=datetime.now(timezone.utc).isoformat()))
    data['status']='Ready'; return put(owner,'design',data,id)

@app.get('/api/v1/designs/{id}/brief.pdf')
def brief(id: str, owner: Owner, version: int | None = None):
    d=get(owner,'design',id)
    if not d['versions']: raise HTTPException(409, 'Confirm design and measurements first')
    index = len(d['versions']) if version is None else version
    if index < 1 or index > len(d['versions']): raise HTTPException(404,'Version not found')
    snapshot=d['versions'][index-1]
    source=None
    if snapshot.get('inspiration_id'):
        source=UPLOADS/get(owner,'inspiration',snapshot['inspiration_id'])['key']
    content=build_specification(id,snapshot,source)
    return Response(content,media_type='application/pdf',headers={'Content-Disposition':f'attachment; filename="silaiD-{id[:8]}-v{index}.pdf"'})

class Feedback(BaseModel):
    fit: Literal['Just right', 'Too tight', 'Too loose']
    notes: str = Field(max_length=2000, default='')

@app.post('/api/v1/designs/{id}/feedback')
def feedback(id: str, body: Feedback, owner: Owner):
    d=get(owner,'design',id)
    if not d['versions']: raise HTTPException(409,'Confirm a design first')
    return put(owner,'feedback',dict(**body.model_dump(),design_id=id, version=len(d['versions']),created=datetime.now(timezone.utc).isoformat()))

@app.get('/api/v1/feedback')
def feedbacks(owner: Owner): return listing(owner,'feedback')

class Share(BaseModel):
    phone: str = Field(pattern=r'^\+8801[3-9]\d{8}$')
    consent: Literal[True]
    request_id: str = Field(min_length=8,max_length=100)

@app.post('/api/v1/designs/{id}/share')
def share(id: str, body: Share, owner: Owner):
    d=get(owner,'design',id)
    if d['status'] != 'Ready': raise HTTPException(409,'Confirm the current design before sharing')
    for n in listing(owner,'notification'):
        if n['request_id'] == body.request_id: return n
    return put(owner,'notification',dict(design_id=id, version=len(d['versions']),phone=body.phone,request_id=body.request_id,consent=True,status='Simulated — no SMS sent',created=datetime.now(timezone.utc).isoformat()))

@app.get('/api/v1/notifications')
def notifications(owner: Owner): return listing(owner,'notification')

install_vision_routes(app, Owner, get, put, listing, UPLOADS)
install_tailoring_routes(app, Owner, get, put, listing, engine, Record)
install_customer_updates(app, Owner, get, engine, Record)
install_channel_routes(app, Owner, get, engine, Record)
install_subscription_routes(app, Owner, put, engine, Record)
install_subscription_lifecycle(app, Owner, engine, Record)
install_subscription_webhook(app, engine, Record)
install_beauty_routes(app, Owner, get, put, listing, engine, Record, UPLOADS)
install_color_routes(app, Owner, engine)
install_tryon_routes(app, Owner, get, put, listing, engine, Record, UPLOADS)
install_complete_look_routes(app, Owner, get, put, listing, engine, Record, UPLOADS)

def recover_interrupted_jobs():
    """A restarted process cannot resume an in-memory BackgroundTask."""
    with Session(engine) as startup_session:
        for pending_job in startup_session.exec(select(Record).where(Record.kind.in_(['ai_job','tryon_job']))).all():
            payload = json.loads(pending_job.payload)
            if payload.get('status') in ['queued','running']:
                message = 'The server restarted during analysis. Please retry.' if pending_job.kind == 'ai_job' else 'The server restarted during try-on. Create a new job to retry.'
                payload.update(status='failed', error=message, finished=datetime.now(timezone.utc).isoformat(), updated=datetime.now(timezone.utc).isoformat())
                if pending_job.kind == 'tryon_job':
                    payload.update(interrupted=True, real_inference=False, phase='failed')
                    folder=app.state.tryon_jobs.path(payload.get('experiment_id',pending_job.id))
                    if folder.is_dir():
                        (folder/'cancel.request').touch()
                pending_job.payload = json.dumps(payload)
                startup_session.add(pending_job)
        startup_session.commit()

recover_interrupted_jobs()
