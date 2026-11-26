"""Private persisted analysis jobs and immutable user reviews."""
import logging
from datetime import datetime, timezone
from threading import BoundedSemaphore

from fastapi import BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel, Field, StrictBool

from .vision import GarmentAttributes, VisionInvalidOutput, VisionUnavailable, get_vision_provider
from .local_gpu import slot as gpu_slot

log = logging.getLogger(__name__)
slots = BoundedSemaphore(2)

class AnalyzeRequest(BaseModel):
    external_opt_in: StrictBool = False
    consent_destination: str | None = Field(default=None, max_length=500)

class ReviewRequest(BaseModel):
    attributes: GarmentAttributes
    approved: StrictBool

def now():
    return datetime.now(timezone.utc).isoformat()

def install_vision_routes(app, Owner, get, put, listing, uploads):
    @app.get('/api/v1/vision/status')
    def status(owner: Owner, provider=Depends(get_vision_provider)):
        return provider.status()

    def run(owner, inspiration_id, job_id, provider, uses_local_gpu=False):
        job = get(owner, 'ai_job', job_id); job.pop('id')
        try:
            job.update(status='running', started=now())
            put(owner, 'ai_job', job, job_id)
            inspiration = get(owner, 'inspiration', inspiration_id)
            attributes = provider.analyze(uploads / inspiration['key'])
            # Validate even injected/replaced providers before persisting their result.
            attributes = GarmentAttributes.model_validate(attributes)
            job.update(status='succeeded', attributes=attributes.model_dump(), finished=now())
        except (VisionUnavailable, VisionInvalidOutput) as exc:
            job.update(status='unavailable' if isinstance(exc,VisionUnavailable) else 'failed', error=str(exc), finished=now())
        except Exception as exc:
            # Logs contain the exception type only, never image data, provider tokens or remote response bodies.
            log.warning('Vision job %s failed (%s)', job_id, type(exc).__name__)
            job.update(status='failed', error='Inference failed. Check the local AI runtime or GPU memory, then retry. Your image is still saved; manual editing remains available.', finished=now())
        finally:
            try: put(owner, 'ai_job', job, job_id)
            finally:
                slots.release()
                if uses_local_gpu:gpu_slot.release()

    @app.post('/api/v1/inspirations/{id}/analyze', status_code=202)
    def analyze(id: str, body: AnalyzeRequest, background: BackgroundTasks, owner: Owner, provider=Depends(get_vision_provider)):
        get(owner, 'inspiration', id)
        info = provider.status()
        if not info.available: raise HTTPException(503, info.reason)
        if info.external and (not body.external_opt_in or body.consent_destination != info.destination):
            raise HTTPException(403, 'Explicit opt-in is required before sending this image to '+str(info.destination))
        if not slots.acquire(blocking=False): raise HTTPException(429, 'The local analysis queue is full. Try again shortly.')
        uses_local_gpu = not info.external
        if uses_local_gpu and not gpu_slot.acquire(blocking=False):
            slots.release()
            raise HTTPException(429, 'The local GPU is busy with try-on or garment analysis. Try again after it finishes.')
        try:
            job = put(owner, 'ai_job', dict(inspiration_id=id, provider=info.provider, model=info.model,
                external_opt_in=body.external_opt_in if info.external else False, destination=info.destination,
                status='queued', created=now(), attributes=None, error=None))
        except Exception:
            slots.release()
            if uses_local_gpu:gpu_slot.release()
            raise
        background.add_task(run, owner, id, job['id'], provider, uses_local_gpu)
        return job

    @app.get('/api/v1/inspirations/{id}/analysis')
    def latest(id: str, owner: Owner):
        get(owner, 'inspiration', id)
        jobs = [j for j in listing(owner,'ai_job') if j['inspiration_id']==id]
        return max(jobs,key=lambda j:j['created']) if jobs else None

    @app.get('/api/v1/vision/jobs/{id}')
    def job(id: str, owner: Owner):
        return get(owner, 'ai_job', id)

    @app.post('/api/v1/inspirations/{id}/analyses/{job_id}/review')
    def review(id: str, job_id: str, body: ReviewRequest, owner: Owner):
        get(owner, 'inspiration', id)
        job = get(owner, 'ai_job', job_id)
        if job['inspiration_id'] != id: raise HTTPException(404, 'Analysis not found for this inspiration')
        if job['status'] != 'succeeded': raise HTTPException(409, 'Only successful model output can be reviewed')
        if not body.approved: raise HTTPException(422, 'Review and approval are required')
        return put(owner, 'analysis_review', dict(inspiration_id=id, job_id=job_id, attributes=body.attributes.model_dump(), approved=True, created=now()))
