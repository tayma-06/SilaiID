"""Private beauty photographs and landmark-anchored makeup looks."""
import base64
import binascii
import io
import secrets
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import HTTPException, UploadFile
from fastapi.responses import Response
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel, Field, StrictBool
from sqlmodel import Session, select

MAX_IMAGE_BYTES = 10 * 1024 * 1024
MAX_PREVIEW_BYTES = 6 * 1024 * 1024
MAX_PIXELS = 25_000_000
CATEGORIES = ('lipstick', 'blush', 'eyeshadow', 'eyeliner', 'highlighter', 'contour')


def now():
    return datetime.now(timezone.utc).isoformat()


class Landmark(BaseModel):
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    z: float = Field(default=0, ge=-1, le=1)


class MakeupEffect(BaseModel):
    enabled: bool
    shade: str = Field(pattern=r'^#[0-9a-fA-F]{6}$')
    intensity: float = Field(ge=0, le=1)
    finish: Literal['matte', 'satin', 'gloss'] = 'satin'


class BeautyLookRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    photo_id: str = Field(min_length=1, max_length=64)
    effects: dict[Literal['lipstick', 'blush', 'eyeshadow', 'eyeliner', 'highlighter', 'contour'], MakeupEffect]
    landmarks: list[Landmark] = Field(min_length=1, max_length=512)
    preview_base64: str = Field(min_length=100, max_length=9_000_000)
    consent: StrictBool


def normalize_photo(raw: bytes) -> bytes:
    if not raw or len(raw) > MAX_IMAGE_BYTES:
        raise HTTPException(413, 'Image must be smaller than 10 MB')
    try:
        with Image.open(io.BytesIO(raw)) as source:
            if source.format not in ['JPEG', 'PNG', 'WEBP'] or source.width * source.height > MAX_PIXELS:
                raise ValueError()
            source.load()
            image = ImageOps.exif_transpose(source).convert('RGB')
            image.thumbnail((1600, 1600))
            output = io.BytesIO()
            image.save(output, format='JPEG', quality=88)
            return output.getvalue()
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(422, 'Choose a valid JPEG, PNG, or WebP face photo under 25 megapixels')


def decode_preview(value: str) -> bytes:
    prefix = 'data:image/png;base64,'
    if not value.startswith(prefix) or len(value) > 9_000_000:
        raise HTTPException(422, 'Save requires a PNG preview rendered from the uploaded photo')
    try:
        raw = base64.b64decode(value[len(prefix):], validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(422, 'The preview image is not valid PNG data')
    if not raw or len(raw) > MAX_PREVIEW_BYTES:
        raise HTTPException(413, 'The preview image is too large')
    try:
        with Image.open(io.BytesIO(raw)) as image:
            if image.format != 'PNG' or image.width * image.height > MAX_PIXELS:
                raise ValueError()
            image.verify()
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(422, 'The preview image is not a valid PNG')
    return raw


def install_beauty_routes(app, Owner, get, put, listing, engine, Record, uploads):
    photos = uploads / 'beauty' / 'photos'
    previews = uploads / 'beauty' / 'previews'
    photos.mkdir(parents=True, exist_ok=True)
    previews.mkdir(parents=True, exist_ok=True)

    def erase(owner, kind, record_id):
        with Session(engine) as session:
            record = session.get(Record, record_id)
            if not record or record.owner != owner or record.kind != kind:
                raise HTTPException(404, 'Record not found')
            session.delete(record)
            session.commit()

    def remove(path: Path):
        try:
            path.unlink(missing_ok=True)
        except OSError:
            pass

    @app.get('/api/v1/beauty/status')
    def status(owner: Owner):
        return {
            'landmark_provider': 'MediaPipe Face Landmarker',
            'model': 'face_landmarker.task (float16/1)',
            'processing': 'In your browser. Photos are never sent to an AI provider.',
            'renderer': 'Canvas 2D landmark overlays',
            'effects': list(CATEGORIES),
        }

    @app.get('/api/v1/beauty/photos')
    def beauty_photos(owner: Owner):
        return listing(owner, 'beauty_photo')

    @app.post('/api/v1/beauty/photos', status_code=201)
    async def upload_photo(file: UploadFile, owner: Owner):
        raw = await file.read(MAX_IMAGE_BYTES + 1)
        content = normalize_photo(raw)
        key = secrets.token_hex(16) + '.jpg'
        (photos / key).write_bytes(content)
        return put(owner, 'beauty_photo', {
            'key': key,
            'purpose': 'private selfie for on-device landmark detection',
            'created': now(),
        })

    @app.get('/api/v1/beauty/photos/{id}/image')
    def photo_image(id: str, owner: Owner):
        record = get(owner, 'beauty_photo', id)
        path = photos / record['key']
        if not path.is_file():
            raise HTTPException(404, 'Photo is no longer available')
        return Response(path.read_bytes(), media_type='image/jpeg', headers={'Cache-Control': 'private, no-store'})

    @app.delete('/api/v1/beauty/photos/{id}')
    def delete_photo(id: str, owner: Owner):
        get(owner, 'beauty_photo', id)
        looks = [look for look in listing(owner, 'beauty_look') if look.get('photo_id') == id]
        for look in looks:
            remove(previews / look['preview_key'])
            erase(owner, 'beauty_look', look['id'])
        remove(photos / get(owner, 'beauty_photo', id)['key'])
        erase(owner, 'beauty_photo', id)
        return {'status': 'deleted', 'looks_removed': len(looks)}

    @app.get('/api/v1/beauty/looks')
    def beauty_looks(owner: Owner):
        return listing(owner, 'beauty_look')

    @app.post('/api/v1/beauty/looks', status_code=201)
    def save_look(body: BeautyLookRequest, owner: Owner):
        if not body.consent:
            raise HTTPException(422, 'Confirm that this preview is saved privately to your workspace')
        photo = get(owner, 'beauty_photo', body.photo_id)
        if not (photos / photo['key']).is_file():
            raise HTTPException(409, 'The selected photo is no longer available')
        if not any(effect.enabled and effect.intensity > 0 for effect in body.effects.values()):
            raise HTTPException(422, 'Choose at least one visible makeup effect')
        preview = decode_preview(body.preview_base64)
        key = secrets.token_hex(16) + '.png'
        (previews / key).write_bytes(preview)
        try:
            return put(owner, 'beauty_look', {
                'name': body.name,
                'photo_id': body.photo_id,
                'effects': {category: effect.model_dump() for category, effect in body.effects.items()},
                'landmarks': [point.model_dump() for point in body.landmarks],
                'preview_key': key,
                'landmark_provider': 'MediaPipe Face Landmarker',
                'renderer': 'Canvas 2D overlay — a visual preview, not a product match',
                'consent': True,
                'created': now(),
            })
        except Exception:
            remove(previews / key)
            raise

    @app.get('/api/v1/beauty/looks/{id}/image')
    def look_image(id: str, owner: Owner):
        record = get(owner, 'beauty_look', id)
        path = previews / record['preview_key']
        if not path.is_file():
            raise HTTPException(404, 'Preview is no longer available')
        return Response(path.read_bytes(), media_type='image/png', headers={'Cache-Control': 'private, no-store'})

    @app.delete('/api/v1/beauty/looks/{id}')
    def delete_look(id: str, owner: Owner):
        record = get(owner, 'beauty_look', id)
        remove(previews / record['preview_key'])
        erase(owner, 'beauty_look', id)
        return {'status': 'deleted'}
