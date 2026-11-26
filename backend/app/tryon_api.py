"""Local-only research virtual try-on backed by the isolated FASHN worker.

This module never downloads models, never calls an external provider, and never
publishes a result unless the real worker reports genuine inference.
"""
import hashlib
import json
import os
import secrets
import sys
from threading import Lock
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import BackgroundTasks, Depends, Form, HTTPException, Request, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlmodel import Session

from .beauty_api import normalize_photo
from .local_gpu import slot as gpu_slot

REPO = Path(__file__).resolve().parents[2]
if str(REPO / 'experiments') not in sys.path:
    sys.path.insert(0, str(REPO / 'experiments'))
from tryon.poc import LABEL, TryOnJobs  # noqa: E402

MAX_IMAGE_BYTES = 10 * 1024 * 1024
CATEGORIES = ('tops', 'bottoms', 'one-pieces')
CUSTOMIZED_BLOCKER = (
    'Customized-design try-on is unavailable: saved designs store garment choices and a '
    'schematic drawing, not edited garment pixels. Only the exact original source photograph '
    'can be supplied as model input.'
)
LICENSING = (
    'FASHN VTON source and DWPose are Apache-2.0; the human parser inherits NVIDIA SegFormer '
    'non-commercial research/evaluation terms. The complete stack is not cleared for commercial deployment.'
)
RESTRICTIONS = [
    'Local loopback operator approval required (TRYON_RESEARCH_ENABLED=true).',
    'Offline isolated worker only; no external provider, no paid API and no model downloads.',
    'Never run concurrently with Qwen on the 8 GB GPU.',
    'Outputs are visualizations, not fitting guarantees.',
]
START_LOCK = Lock()


def now():
    return datetime.now(timezone.utc).isoformat()


def research_enabled():
    return os.getenv('TRYON_RESEARCH_ENABLED', 'false').strip().lower() == 'true'


def require_loopback(request: Request):
    host = request.client.host if request.client else ''
    if host not in ('127.0.0.1', '::1', 'testclient'):
        raise HTTPException(403, 'Try-on research is restricted to loopback connections.')


def require_local(request: Request):
    require_loopback(request)
    if not research_enabled():
        raise HTTPException(403, 'Local try-on research is disabled. Set TRYON_RESEARCH_ENABLED=true on a trusted machine.')


def get_tryon_jobs(request: Request):
    return request.app.state.tryon_jobs


def sha256(path: Path):
    digest = hashlib.sha256()
    with path.open('rb') as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


def public_job(record):
    return {key: value for key, value in record.items() if key != 'owner'}


class TryOnJobRequest(BaseModel):
    model_config = {'extra': 'forbid'}
    garment_design_id: str = Field(min_length=1, max_length=64)
    person_photo_id: str = Field(min_length=1, max_length=64)
    mode: Literal['original', 'customized']
    category: Literal['tops', 'bottoms', 'one-pieces'] = 'one-pieces'
    steps: int = Field(default=20, ge=20, le=50)
    basis: str = Field(min_length=10, max_length=500)
    consent: Literal[True]
    person_sha256: str = Field(pattern=r'^[a-f0-9]{64}$')
    garment_sha256: str = Field(pattern=r'^[a-f0-9]{64}$')


def sync_job(record, state):
    record.update({
        'status': state.get('status', record.get('status', 'queued')),
        'progress': int(state.get('progress', record.get('progress', 0))),
        'phase': state.get('phase', record.get('phase', 'queued')),
        'real_inference': bool(state.get('real_inference', False)),
        'output_sha256': state.get('output_sha256'),
        'elapsed_seconds': state.get('elapsed_seconds'),
        'error': state.get('error'),
        'updated': now(),
    })
    report = state.get('report') or {}
    record['report'] = {key: report[key] for key in [
        'device', 'load_seconds', 'inference_seconds', 'total_seconds',
        'peak_torch_reserved_bytes', 'peak_torch_allocated_bytes', 'output_size', 'settings',
        'model', 'source_revision', 'model_revision', 'weights_loaded', 'finite_sampling_steps',
        'output_channel_stddev', 'environment', 'dtype'
    ] if key in report}
    return record


def install_tryon_routes(app, Owner, get, put, listing, engine, Record, uploads):
    root = uploads / 'tryon'
    photos_dir = root / 'persons'
    permissions_dir = root / 'permissions'
    for folder in [photos_dir, permissions_dir]:
        folder.mkdir(parents=True, exist_ok=True)
    app.state.tryon_jobs = TryOnJobs(root / 'jobs')

    def erase(owner, kind, record_id):
        with Session(engine) as session:
            record = session.get(Record, record_id)
            if not record or record.owner != owner or record.kind != kind:
                raise HTTPException(404, 'Record not found')
            session.delete(record)
            session.commit()

    def put_job(owner, job_id, data):
        with Session(engine) as session:
            record = session.get(Record, job_id)
            if record:
                if record.owner != owner or record.kind != 'tryon_job':
                    raise HTTPException(404, 'Record not found')
                record.payload = json.dumps(data)
            else:
                record = Record(id=job_id, owner=owner, kind='tryon_job', payload=json.dumps(data))
            session.add(record)
            session.commit()
            session.refresh(record)
            return dict(id=record.id, **data)

    def remove(path):
        try:
            path.unlink(missing_ok=True)
        except OSError:
            pass

    def live(owner, job_id, jobs):
        record = get(owner, 'tryon_job', job_id)
        folder = jobs.path(record['experiment_id'])
        if not (folder / 'state.json').is_file():
            raise HTTPException(404, 'Local job files are no longer available')
        # Recovery is authoritative: an orphaned worker may still update its file.
        if record.get('interrupted'):
            return record
        if record.get('status') in ('succeeded','failed','cancelled'):
            return record
        synced = sync_job(dict(record), jobs.read(record['experiment_id']))
        payload = {key: value for key, value in synced.items() if key != 'id'}
        return put_job(owner, job_id, payload)

    def run_job(jobs, job_id, owner):
        try:
            try:
                state = jobs.run(job_id)
            except Exception as exc:
                state = {'status': 'failed', 'phase': 'failed', 'error': str(exc), 'real_inference': False}
            existing = get(owner, 'tryon_job', job_id)
            payload = {key: value for key, value in existing.items() if key != 'id'}
            if not payload.get('interrupted'):
                put_job(owner, job_id, sync_job(payload, state))
        except HTTPException:
            return
        finally:
            gpu_slot.release()

    @app.get('/api/v1/try-on/status')
    def status(request: Request, owner: Owner):
        ready = all(path.is_file() for path in [
            REPO / 'backend/.venv-tryon/Scripts/python.exe',
            REPO / 'backend/models/fashn-vton/model.safetensors',
            REPO / 'backend/models/fashn-vton/dwpose/yolox_l.onnx',
            REPO / 'backend/models/fashn-vton/dwpose/dw-ll_ucoco_384.onnx',
            REPO / 'backend/models/fashn-vton/parser/model.safetensors',
            REPO / 'backend/models/fashn-source/src/fashn_vton/pipeline.py',
        ])
        return {
            'enabled': research_enabled(),
            'loopback_only': True,
            'ready': ready,
            'provider': 'FASHN VTON v1.5 isolated offline worker',
            'label': LABEL,
            'licensing': LICENSING,
            'restrictions': RESTRICTIONS,
            'customized_garment': {'available': False, 'reason': CUSTOMIZED_BLOCKER},
            'processing': 'Local CUDA worker. No model downloads, no external provider and no paid API calls.',
        }

    @app.get('/api/v1/try-on/garments')
    def garments(owner: Owner):
        result = []
        for design in listing(owner, 'design'):
            source_id = design.get('inspiration_id')
            available = False
            if source_id:
                try:
                    inspiration = get(owner, 'inspiration', source_id)
                    available = (uploads / inspiration['key']).is_file()
                except HTTPException:
                    available = False
            result.append({
                'id': design['id'],
                'name': design.get('name', 'Untitled design'),
                'mode': 'original' if source_id else 'customized',
                'source_image_id': source_id,
                'sha256': sha256(uploads / inspiration['key']) if available else None,
                'available': available,
                'garment': design.get('garment'),
                'silhouette': design.get('silhouette'),
                'color': design.get('color'),
                'updated': design.get('updated'),
                'reason': None if available else CUSTOMIZED_BLOCKER,
            })
        return result

    @app.post('/api/v1/try-on/photos', status_code=201)
    async def upload_photo(request: Request, file: UploadFile, owner: Owner, name: str = Form('Full-body photograph', min_length=1, max_length=100)):
        require_local(request)
        raw = await file.read(MAX_IMAGE_BYTES + 1)
        image = normalize_photo(raw)
        key = secrets.token_hex(16) + '.jpg'
        (photos_dir / key).write_bytes(image)
        return put(owner, 'tryon_photo', {
            'key': key, 'name': name, 'purpose': 'private full-body try-on input',
            'sha256': sha256(photos_dir / key), 'created': now(),
        })

    @app.get('/api/v1/try-on/photos')
    def photos(owner: Owner):
        return listing(owner, 'tryon_photo')

    @app.get('/api/v1/try-on/photos/{photo_id}/image')
    def photo_image(photo_id: str, owner: Owner):
        record = get(owner, 'tryon_photo', photo_id)
        path = photos_dir / record['key']
        if not path.is_file():
            raise HTTPException(404, 'Private photo file is no longer available')
        return Response(path.read_bytes(), media_type='image/jpeg', headers={'Cache-Control': 'private, no-store'})

    @app.delete('/api/v1/try-on/photos/{photo_id}')
    def delete_photo(photo_id: str, owner: Owner):
        record = get(owner, 'tryon_photo', photo_id)
        for job in listing(owner, 'tryon_job'):
            if job.get('person_photo_id') == photo_id:
                try:
                    app.state.tryon_jobs.delete(job['experiment_id'])
                except (RuntimeError, OSError, ValueError) as exc:
                    raise HTTPException(409, 'Photo deletion is waiting for its worker to stop. Retry shortly.') from exc
                erase(owner, 'tryon_job', job['id'])
        remove(photos_dir / record['key'])
        erase(owner, 'tryon_photo', photo_id)
        return {'status': 'deleted'}

    @app.post('/api/v1/try-on/jobs', status_code=201)
    def create_job(request: Request, body: TryOnJobRequest, owner: Owner, jobs=Depends(get_tryon_jobs)):
        require_local(request)
        if body.mode != 'original':
            raise HTTPException(422, CUSTOMIZED_BLOCKER)
        design = get(owner, 'design', body.garment_design_id)
        source_id = design.get('inspiration_id')
        if not source_id:
            raise HTTPException(422, CUSTOMIZED_BLOCKER)
        inspiration = get(owner, 'inspiration', source_id)
        photo = get(owner, 'tryon_photo', body.person_photo_id)
        person_path = photos_dir / photo['key']
        garment_path = uploads / inspiration['key']
        if not person_path.is_file() or not garment_path.is_file():
            raise HTTPException(409, 'A selected private image file is no longer available')
        person_hash, garment_hash = sha256(person_path), sha256(garment_path)
        if person_hash != body.person_sha256 or garment_hash != body.garment_sha256:
            raise HTTPException(409, 'The selected image changed. Preview and approve the current image pair again.')
        evidence = {
            'person': {
                'local_processing_permitted': True,
                'basis': body.basis,
                'sha256': person_hash,
                'source': 'private full-body photograph supplied by the account owner',
            },
            'garment': {
                'local_processing_permitted': True,
                'basis': body.basis,
                'sha256': garment_hash,
                'source_id': source_id,
                'source_type': 'exact original source garment photograph',
            },
            'purpose': 'Local non-commercial research/evaluation only; inputs and derivatives remain private.',
        }
        evidence_path = permissions_dir / (secrets.token_hex(12) + '.json')
        evidence_path.write_text(json.dumps(evidence, indent=2), encoding='utf-8')
        try:
            job_id = jobs.create(person_path, garment_path, evidence_path, body.category, body.steps)
        except (ValueError, OSError) as exc:
            raise HTTPException(422, str(exc))
        finally:
            remove(evidence_path)
        record = put_job(owner, job_id, {
            'experiment_id': job_id,
            'design_id': design['id'],
            'design_name': design.get('name', 'Untitled design'),
            'source_image_id': source_id,
            'garment_sha256': garment_hash,
            'person_photo_id': body.person_photo_id,
            'person_sha256': person_hash,
            'mode': 'original',
            'category': body.category,
            'steps': body.steps,
            'seed': 42,
            'consent': body.consent,
            'basis': body.basis,
            'label': LABEL,
            'disclaimer': 'Visualization - not a fitting guarantee. Local research/evaluation only.',
            'status': 'queued',
            'progress': 0,
            'phase': 'queued',
            'real_inference': False,
            'output_sha256': None,
            'error': None,
            'report': {},
            'saved': False,
            'created': now(),
            'updated': now(),
        })
        return public_job(record)

    @app.post('/api/v1/try-on/jobs/{job_id}/start')
    def start_job(request: Request, job_id: str, owner: Owner, background_tasks: BackgroundTasks, jobs=Depends(get_tryon_jobs)):
        require_local(request)
        with START_LOCK:
            record = live(owner, job_id, jobs)
            if record['status'] != 'queued' or record.get('start_requested'):
                raise HTTPException(409, 'A job can be attempted only once. Create a new job to retry.')
            if any(item.get('start_requested') and item.get('status') in ('queued','running') for item in all_jobs()):
                raise HTTPException(409, 'Another local try-on is active. Wait for it or cancel it first.')
            if not gpu_slot.acquire(blocking=False):
                raise HTTPException(409, 'The local GPU is busy with garment analysis or try-on. Retry after it finishes.')
            try:
                record.pop('id');record['start_requested'] = True
                put_job(owner, job_id, record)
            except Exception:
                gpu_slot.release();raise
            background_tasks.add_task(run_job, jobs, job_id, owner)
        return {'status': 'queued', 'message': 'Local offline worker started. No external provider is used.'}

    def all_jobs():
        from sqlmodel import select
        with Session(engine) as session:
            return [json.loads(item.payload) for item in session.exec(select(Record).where(Record.kind == 'tryon_job')).all()]

    @app.post('/api/v1/try-on/jobs/{job_id}/save')
    def save_result(job_id: str, owner: Owner, jobs=Depends(get_tryon_jobs)):
        record = live(owner, job_id, jobs)
        if record['status'] != 'succeeded' or not record.get('real_inference'):
            raise HTTPException(409, 'Only a genuine completed result can be saved.')
        record.pop('id');record.update(saved=True, updated=now())
        return public_job(put_job(owner, job_id, record))

    @app.get('/api/v1/try-on/jobs')
    def jobs_list(owner: Owner, jobs=Depends(get_tryon_jobs)):
        result = []
        for record in listing(owner, 'tryon_job'):
            try:
                result.append(public_job(live(owner, record['id'], jobs)))
            except HTTPException:
                result.append(public_job(record))
        return sorted(result, key=lambda item: item.get('created', ''), reverse=True)

    @app.get('/api/v1/try-on/jobs/{job_id}')
    def job_status(job_id: str, owner: Owner, jobs=Depends(get_tryon_jobs)):
        return public_job(live(owner, job_id, jobs))

    @app.post('/api/v1/try-on/jobs/{job_id}/cancel')
    def cancel_job(request: Request, job_id: str, owner: Owner, jobs=Depends(get_tryon_jobs)):
        require_local(request)
        get(owner, 'tryon_job', job_id)
        jobs.cancel(job_id)
        return public_job(live(owner, job_id, jobs))

    @app.delete('/api/v1/try-on/jobs/{job_id}')
    def delete_job(request: Request, job_id: str, owner: Owner, jobs=Depends(get_tryon_jobs)):
        require_loopback(request) # Privacy erasure remains available when generation is disabled.
        get(owner, 'tryon_job', job_id)
        try:
            jobs.delete(job_id)
        except (RuntimeError, OSError, ValueError) as exc:
            raise HTTPException(409, str(exc))
        erase(owner, 'tryon_job', job_id)
        return {'status': 'deleted'}

    @app.get('/api/v1/try-on/jobs/{job_id}/input/{role}')
    def job_input(job_id: str, role: Literal['person', 'garment'], owner: Owner, jobs=Depends(get_tryon_jobs)):
        record = get(owner, 'tryon_job', job_id)
        path = jobs.path(record['experiment_id']) / (role + '.png')
        if not path.is_file():
            raise HTTPException(404, 'Input image is not available')
        return Response(path.read_bytes(), media_type='image/png', headers={'Cache-Control': 'private, no-store'})

    @app.get('/api/v1/try-on/jobs/{job_id}/result')
    def job_result(job_id: str, owner: Owner, download: bool = False, jobs=Depends(get_tryon_jobs)):
        record = live(owner, job_id, jobs)
        if record['status'] != 'succeeded' or not record.get('real_inference'):
            raise HTTPException(409, 'No genuine generated result is available for this job')
        path = jobs.path(record['experiment_id']) / 'result.png'
        if not path.is_file() or sha256(path) != record.get('output_sha256'):
            raise HTTPException(409, 'The generated result failed verification')
        headers = {'Cache-Control': 'private, no-store'}
        if download:
            headers['Content-Disposition'] = f'attachment; filename="silaiD-tryon-{job_id[:8]}.png"'
        return Response(path.read_bytes(), media_type='image/png', headers=headers)
