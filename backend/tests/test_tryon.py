"""Owner-scoped local try-on jobs; real inference is never simulated by the product."""
import hashlib
import io
import json
import secrets
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlmodel import Session

from app.main import UPLOADS, Record, app, engine, recover_interrupted_jobs
from app.tryon_api import get_tryon_jobs

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'experiments'))
from tryon.poc import TryOnJobs, write_json  # noqa: E402

client = TestClient(app)


def image_bytes(color='red'):
    buffer = io.BytesIO()
    Image.new('RGB', (240, 320), color).save(buffer, format='PNG')
    return buffer.getvalue()


class WorkerDouble(TryOnJobs):
    """Offline test double: proves route/state handling without running CUDA."""

    def run(self, identifier):
        folder = self.path(identifier)
        state = self.read(identifier)
        state.update(status='running', phase='starting_worker')
        write_json(folder / 'state.json', state)
        Image.new('RGB', (16, 16), 'green').save(folder / 'result.png')
        state.update(status='succeeded', phase='complete', progress=100, real_inference=True,
                     output_sha256=hashlib.sha256((folder / 'result.png').read_bytes()).hexdigest(),
                     report={'device': 'worker-double', 'total_seconds': 0.1})
        write_json(folder / 'state.json', state)
        return state


worker = WorkerDouble(UPLOADS / 'tryon' / 'jobs')


@pytest.fixture(autouse=True)
def local_worker(monkeypatch):
    monkeypatch.setenv('TRYON_RESEARCH_ENABLED', 'true')
    app.dependency_overrides[get_tryon_jobs] = lambda: worker
    yield
    app.dependency_overrides.pop(get_tryon_jobs, None)


def account():
    email = 'tryon-' + secrets.token_hex(6) + '@example.test'
    response = client.post('/api/v1/auth/register', json={'name': 'Try-on tester', 'email': email, 'password': 'long-enough-password'})
    assert response.status_code == 200, response.text
    return {'Authorization': 'Bearer ' + response.json()['token']}


def setup_inputs(headers, name='Kurti'):
    inspiration = client.post('/api/v1/inspirations', files={'file': ('garment.png', image_bytes('blue'), 'image/png')}, headers=headers)
    assert inspiration.status_code == 200, inspiration.text
    design = client.post('/api/v1/designs', json={'name': name, 'inspiration_id': inspiration.json()['id']}, headers=headers)
    assert design.status_code == 200, design.text
    photo = client.post('/api/v1/try-on/photos', files={'file': ('person.png', image_bytes('orange'), 'image/png')},
                        data={'name': 'Full body'}, headers=headers)
    assert photo.status_code == 201, photo.text
    value=design.json()
    value['garment_sha256']=hashlib.sha256(client.get(f"/api/v1/inspirations/{inspiration.json()['id']}/image",headers=headers).content).hexdigest()
    return value, photo.json()


def job_body(design, photo, **overrides):
    return {'garment_design_id': design['id'], 'person_photo_id': photo['id'], 'mode': 'original',
            'category': 'one-pieces', 'steps': 20, 'basis': 'Local research with my own photograph.',
            'consent': True, 'person_sha256':photo['sha256'], 'garment_sha256':design['garment_sha256'], **overrides}


def test_status_is_default_off_and_exposes_licensing(monkeypatch):
    monkeypatch.delenv('TRYON_RESEARCH_ENABLED', raising=False)
    headers = account()
    body = client.get('/api/v1/try-on/status', headers=headers).json()
    assert body['enabled'] is False
    assert body['loopback_only'] is True
    assert 'non-commercial' in body['licensing'].lower()
    assert body['customized_garment']['available'] is False
    assert client.post('/api/v1/try-on/jobs', headers=headers, json={}).status_code in (403, 422)


def test_private_photos_require_authentication_and_owner():
    owner, other = account(), account()
    assert client.get('/api/v1/try-on/photos').status_code == 401
    created = client.post('/api/v1/try-on/photos', files={'file': ('person.png', image_bytes(), 'image/png')},
                          data={'name': 'Full body'}, headers=owner)
    assert created.status_code == 201, created.text
    photo = created.json()
    assert client.get(f"/api/v1/try-on/photos/{photo['id']}/image", headers=owner).headers['cache-control'] == 'private, no-store'
    assert client.get(f"/api/v1/try-on/photos/{photo['id']}/image", headers=other).status_code == 404
    assert client.delete(f"/api/v1/try-on/photos/{photo['id']}", headers=other).status_code == 404
    assert client.delete(f"/api/v1/try-on/photos/{photo['id']}", headers=owner).status_code == 200


def test_garments_distinguish_original_and_customized_sources():
    headers = account()
    client.post('/api/v1/designs', json={'name': 'Customized only'}, headers=headers)
    design, _ = setup_inputs(headers, 'Source design')
    items = client.get('/api/v1/try-on/garments', headers=headers).json()
    by_id = {item['id']: item for item in items}
    assert by_id[design['id']]['mode'] == 'original'
    assert by_id[design['id']]['available'] is True
    assert by_id[design['id']]['source_image_id']
    customized = next(item for item in items if item['name'] == 'Customized only')
    assert customized['mode'] == 'customized'
    assert customized['available'] is False
    assert 'edited garment pixels' in customized['reason']


def test_job_lifecycle_reports_real_progress_and_publishes_verified_result():
    headers = account()
    design, photo = setup_inputs(headers)
    assert client.post('/api/v1/try-on/jobs', headers=headers, json=job_body(design, photo, mode='customized')).status_code == 422
    assert client.post('/api/v1/try-on/jobs', headers=headers, json=job_body(design, photo, consent=False)).status_code == 422
    created = client.post('/api/v1/try-on/jobs', headers=headers, json=job_body(design, photo))
    assert created.status_code == 201, created.text
    job = created.json()
    assert job['status'] == 'queued' and job['mode'] == 'original'
    assert job['garment_sha256'] and job['person_sha256']
    assert client.get(f"/api/v1/try-on/jobs/{job['id']}/result", headers=headers).status_code == 409
    started = client.post(f"/api/v1/try-on/jobs/{job['id']}/start", headers=headers)
    assert started.status_code == 200, started.text
    status = client.get(f"/api/v1/try-on/jobs/{job['id']}", headers=headers).json()
    assert status['status'] == 'succeeded'
    assert status['progress'] == 100
    assert status['real_inference'] is True
    assert client.post(f"/api/v1/try-on/jobs/{job['id']}/save",headers=headers).json()['saved'] is True
    result = client.get(f"/api/v1/try-on/jobs/{job['id']}/result", headers=headers)
    assert result.status_code == 200 and result.headers['content-type'] == 'image/png'
    assert hashlib.sha256(result.content).hexdigest() == status['output_sha256']
    assert client.get(f"/api/v1/try-on/jobs/{job['id']}/input/person", headers=headers).status_code == 200
    assert 'attachment' in client.get(f"/api/v1/try-on/jobs/{job['id']}/result?download=true", headers=headers).headers.get('content-disposition', '')
    saved = client.get('/api/v1/try-on/jobs', headers=headers).json()
    assert saved[0]['design_name'] == 'Kurti'
    assert client.delete(f"/api/v1/try-on/jobs/{job['id']}", headers=headers).status_code == 200
    assert client.get(f"/api/v1/try-on/jobs/{job['id']}", headers=headers).status_code == 404


def test_failed_inference_is_never_published():
    headers = account()
    design, photo = setup_inputs(headers)
    job = client.post('/api/v1/try-on/jobs', headers=headers, json=job_body(design, photo)).json()
    folder = worker.path(job['id'])
    state = worker.read(job['id'])
    state.update(status='failed', phase='failed', error='Local worker failed', real_inference=False)
    write_json(folder / 'state.json', state)
    status = client.get(f"/api/v1/try-on/jobs/{job['id']}", headers=headers).json()
    assert status['status'] == 'failed' and status['real_inference'] is False
    assert client.get(f"/api/v1/try-on/jobs/{job['id']}/result", headers=headers).status_code == 409


def test_jobs_are_owner_scoped_and_restart_marks_pending_failed():
    owner, other = account(), account()
    design, photo = setup_inputs(owner)
    job = client.post('/api/v1/try-on/jobs', headers=owner, json=job_body(design, photo)).json()
    assert client.get(f"/api/v1/try-on/jobs/{job['id']}", headers=other).status_code == 404
    assert client.post(f"/api/v1/try-on/jobs/{job['id']}/start", headers=other).status_code == 404
    assert client.delete(f"/api/v1/try-on/jobs/{job['id']}", headers=other).status_code == 404
    with Session(engine) as session:
        record = session.get(Record, job['id'])
        payload = json.loads(record.payload)
        payload['status'] = 'running'
        record.payload = json.dumps(payload)
        session.add(record)
        session.commit()
    recover_interrupted_jobs()
    with Session(engine) as session:
        record = session.get(Record, job['id'])
        assert 'restarted during try-on' in json.loads(record.payload)['error']
    # A stale/orphaned disk state must never resurrect an interrupted job.
    assert client.get(f"/api/v1/try-on/jobs/{job['id']}",headers=owner).json()['status']=='failed'


def test_pair_hashes_cancel_and_source_photo_erasure():
    headers=account()
    design,photo=setup_inputs(headers)
    assert client.post('/api/v1/try-on/jobs',headers=headers,json=job_body(design,photo,person_sha256='0'*64)).status_code==409
    job=client.post('/api/v1/try-on/jobs',headers=headers,json=job_body(design,photo)).json()
    assert client.post(f"/api/v1/try-on/jobs/{job['id']}/cancel",headers=headers).json()['status']=='cancelled'
    assert client.post(f"/api/v1/try-on/jobs/{job['id']}/start",headers=headers).status_code==409
    assert client.delete(f"/api/v1/try-on/photos/{photo['id']}",headers=headers).status_code==200
    assert client.get(f"/api/v1/try-on/jobs/{job['id']}",headers=headers).status_code==404
    assert not worker.path(job['id']).exists()


def test_shared_gpu_admission_and_privacy_erasure_when_disabled(monkeypatch):
    from app.local_gpu import slot
    headers=account();design,photo=setup_inputs(headers)
    job=client.post('/api/v1/try-on/jobs',headers=headers,json=job_body(design,photo)).json()
    assert slot.acquire(blocking=False)
    try:
        response=client.post(f"/api/v1/try-on/jobs/{job['id']}/start",headers=headers)
        assert response.status_code==409 and 'GPU is busy' in response.json()['detail']
    finally:slot.release()
    monkeypatch.setenv('TRYON_RESEARCH_ENABLED','false')
    assert client.delete(f"/api/v1/try-on/jobs/{job['id']}",headers=headers).status_code==200
