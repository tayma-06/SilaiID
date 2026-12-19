"""Beauty Studio privacy, landmark persistence and deletion tests."""
import base64
import io
import secrets

from fastapi.testclient import TestClient
from PIL import Image

from app.main import UPLOADS, app

client = TestClient(app)


def account():
    email = 'beauty-' + secrets.token_hex(6) + '@example.test'
    response = client.post('/api/v1/auth/register', json={'name': 'Beauty tester', 'email': email, 'password': 'long-enough-password'})
    assert response.status_code == 200, response.text
    return {'Authorization': 'Bearer ' + response.json()['token']}


def photo_bytes(format='PNG'):
    output = io.BytesIO()
    Image.new('RGB', (180, 220), (222, 196, 174)).save(output, format=format)
    return output.getvalue()


def preview_data_url():
    output = io.BytesIO()
    Image.new('RGBA', (96, 96), (190, 60, 70, 255)).save(output, format='PNG')
    return 'data:image/png;base64,' + base64.b64encode(output.getvalue()).decode()


def landmarks():
    return [{'x': round(0.3 + (index % 20) * 0.02, 3), 'y': round(0.25 + (index % 30) * 0.01, 3), 'z': 0} for index in range(478)]


def effects():
    return {
        'lipstick': {'enabled': True, 'shade': '#9b4943', 'intensity': 0.7, 'finish': 'gloss'},
        'blush': {'enabled': True, 'shade': '#cfaaa1', 'intensity': 0.4, 'finish': 'matte'},
        'eyeshadow': {'enabled': False, 'shade': '#8d9fb7', 'intensity': 0.3, 'finish': 'satin'},
        'eyeliner': {'enabled': False, 'shade': '#2e211f', 'intensity': 0.6, 'finish': 'matte'},
        'highlighter': {'enabled': False, 'shade': '#f2e3cf', 'intensity': 0.35, 'finish': 'gloss'},
        'contour': {'enabled': False, 'shade': '#8a6b5a', 'intensity': 0.3, 'finish': 'matte'},
    }


def upload(headers):
    response = client.post('/api/v1/beauty/photos', files={'file': ('selfie.png', photo_bytes(), 'image/png')}, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def look_body(photo_id, **overrides):
    body = {'name': 'Everyday rose', 'photo_id': photo_id, 'effects': effects(), 'landmarks': landmarks(),
            'preview_base64': preview_data_url(), 'consent': True}
    body.update(overrides)
    return body


def test_photo_upload_requires_auth_and_valid_image():
    assert client.get('/api/v1/beauty/photos').status_code == 401
    owner = account()
    assert 'contour' in client.get('/api/v1/beauty/status', headers=owner).json()['effects']
    invalid = client.post('/api/v1/beauty/photos', files={'file': ('bad.txt', b'not an image', 'text/plain')}, headers=owner)
    assert invalid.status_code == 422
    record = upload(owner)
    assert record['purpose'] == 'private selfie for on-device landmark detection'
    assert (UPLOADS / 'beauty' / 'photos' / record['key']).is_file()
    image = client.get(f"/api/v1/beauty/photos/{record['id']}/image", headers=owner)
    assert image.status_code == 200 and image.headers['content-type'] == 'image/jpeg'
    assert image.headers['cache-control'] == 'private, no-store'
    other = account()
    assert client.get(f"/api/v1/beauty/photos/{record['id']}/image", headers=other).status_code == 404
    assert client.delete(f"/api/v1/beauty/photos/{record['id']}", headers=other).status_code == 404


def test_look_persists_real_landmarks_and_owner_can_delete():
    owner = account()
    photo = upload(owner)
    created = client.post('/api/v1/beauty/looks', json=look_body(photo['id']), headers=owner)
    assert created.status_code == 201, created.text
    look = created.json()
    assert look['landmark_provider'] == 'MediaPipe Face Landmarker'
    assert len(look['landmarks']) == 478
    assert look['effects']['lipstick'] == {'enabled': True, 'shade': '#9b4943', 'intensity': 0.7, 'finish': 'gloss'}
    preview_path = UPLOADS / 'beauty' / 'previews' / look['preview_key']
    assert preview_path.is_file()
    preview = client.get(f"/api/v1/beauty/looks/{look['id']}/image", headers=owner)
    assert preview.status_code == 200 and preview.headers['content-type'] == 'image/png'
    listed = client.get('/api/v1/beauty/looks', headers=owner).json()
    assert [item['id'] for item in listed] == [look['id']]
    other = account()
    assert client.get(f"/api/v1/beauty/looks/{look['id']}/image", headers=other).status_code == 404
    assert client.delete(f"/api/v1/beauty/looks/{look['id']}", headers=other).status_code == 404
    assert client.delete(f"/api/v1/beauty/looks/{look['id']}", headers=owner).status_code == 200
    assert not preview_path.exists()
    assert client.get('/api/v1/beauty/looks', headers=owner).json() == []


def test_look_validation_rejects_false_consent_invalid_shade_and_missing_effect():
    owner = account()
    photo = upload(owner)
    assert client.post('/api/v1/beauty/looks', json=look_body(photo['id'], consent=False), headers=owner).status_code == 422
    bad_shade = look_body(photo['id'])
    bad_shade['effects']['lipstick']['shade'] = 'red'
    assert client.post('/api/v1/beauty/looks', json=bad_shade, headers=owner).status_code == 422
    invisible = look_body(photo['id'])
    for effect in invisible['effects'].values():
        effect['enabled'] = False
    assert client.post('/api/v1/beauty/looks', json=invisible, headers=owner).status_code == 422
    broken_preview = look_body(photo['id'], preview_base64='data:image/png;base64,ZmFrZQ==')
    assert client.post('/api/v1/beauty/looks', json=broken_preview, headers=owner).status_code == 422
    assert client.post('/api/v1/beauty/looks', json=look_body('missing-photo'), headers=owner).status_code == 404


def test_deleting_photo_removes_its_looks_and_private_files():
    owner = account()
    photo = upload(owner)
    first = client.post('/api/v1/beauty/looks', json=look_body(photo['id']), headers=owner).json()
    second = client.post('/api/v1/beauty/looks', json=look_body(photo['id'], name='Second look'), headers=owner).json()
    assert len(client.get('/api/v1/beauty/looks', headers=owner).json()) == 2
    deleted = client.delete(f"/api/v1/beauty/photos/{photo['id']}", headers=owner)
    assert deleted.status_code == 200 and deleted.json()['looks_removed'] == 2
    assert client.get('/api/v1/beauty/looks', headers=owner).json() == []
    assert not (UPLOADS / 'beauty' / 'photos' / photo['key']).exists()
    assert not (UPLOADS / 'beauty' / 'previews' / first['preview_key']).exists()
    assert not (UPLOADS / 'beauty' / 'previews' / second['preview_key']).exists()
    assert client.delete(f"/api/v1/beauty/photos/{photo['id']}", headers=owner).status_code == 404
