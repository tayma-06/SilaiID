"""Personal Color Studio persistence, ownership and migration tests."""
import secrets

from fastapi.testclient import TestClient
from sqlalchemy import inspect
from sqlmodel import Session, select

from app.color_api import ColorPreference
from app.main import app, engine
from app.migrations import upgrade_color_preferences

client = TestClient(app)


def account():
    email = 'color-' + secrets.token_hex(6) + '@example.test'
    response = client.post('/api/v1/auth/register', json={'name': 'Color tester', 'email': email, 'password': 'long-enough-password'})
    assert response.status_code == 200, response.text
    return {'Authorization': 'Bearer ' + response.json()['token']}


def preference(subtype='Warm Spring', family='Spring'):
    return {
        'subtype': subtype,
        'family': family,
        'colors': [{'name': 'Golden yellow', 'hex': '#F4B43A'}, {'name': 'Coral', 'hex': '#F2795B'}],
        'favorites': [{'name': 'Coral', 'hex': '#F2795B'}],
        'notes': 'Preferred for everyday tops',
        'source': 'comparison',
        'acknowledgement': True,
    }


def test_color_status_lists_twelve_documented_subtypes():
    response = client.get('/api/v1/color/status')
    assert response.status_code == 200
    body = response.json()
    assert body['family_count'] == 4
    assert len(body['subtypes']) == 12
    assert 'frameworks' in body['caveat']
    assert 'no automated' in body['analysis'].lower()


def test_color_profile_requires_authentication_and_valid_input():
    assert client.get('/api/v1/color/profile').status_code == 401
    assert client.put('/api/v1/color/profile', json=preference()).status_code == 401
    assert client.delete('/api/v1/color/profile').status_code == 401
    headers = account()
    bad = preference()
    bad['subtype'] = 'Imaginary Season'
    assert client.put('/api/v1/color/profile', json=bad, headers=headers).status_code == 422
    bad = preference(family='Winter')
    assert client.put('/api/v1/color/profile', json=bad, headers=headers).status_code == 422
    bad = preference()
    bad['colors'][0]['hex'] = '#12345'
    assert client.put('/api/v1/color/profile', json=bad, headers=headers).status_code == 422
    bad = preference()
    bad['acknowledgement'] = False
    assert client.put('/api/v1/color/profile', json=bad, headers=headers).status_code == 422


def test_color_profile_updates_reloads_and_validates_ownership():
    owner = account()
    other = account()
    assert client.get('/api/v1/color/profile', headers=owner).json() is None
    created = client.put('/api/v1/color/profile', json=preference(), headers=owner)
    assert created.status_code == 200, created.text
    profile = created.json()
    assert profile['subtype'] == 'Warm Spring'
    assert profile['family'] == 'Spring'
    assert profile['favorites'][0]['hex'] == '#F2795B'
    assert profile['source_url'].startswith('https://')
    assert client.get('/api/v1/color/profile', headers=owner).json()['id'] == profile['id']
    assert client.get('/api/v1/color/profile', headers=other).json() is None
    assert client.delete('/api/v1/color/profile', headers=other).status_code == 404
    assert client.delete('/api/v1/color/favorites/%23F2795B', headers=other).status_code == 404
    updated = preference('Deep Winter', 'Winter')
    updated['notes'] = 'Evening palette'
    changed = client.put('/api/v1/color/profile', json=updated, headers=owner)
    assert changed.status_code == 200
    assert changed.json()['id'] == profile['id']
    assert changed.json()['subtype'] == 'Deep Winter'
    assert changed.json()['updated'] >= profile['updated']
    assert client.get('/api/v1/color/profile', headers=other).json() is None
    with Session(engine) as session:
        rows = session.exec(select(ColorPreference)).all()
        own = [row for row in rows if row.id == profile['id']]
        assert len(own) == 1
        assert own[0].subtype == 'Deep Winter'
        assert own[0].owner != other['Authorization']
    assert client.delete('/api/v1/color/profile', headers=owner).status_code == 200
    assert client.delete('/api/v1/color/profile', headers=owner).status_code == 404


def test_favorite_color_add_and_delete_are_owner_scoped():
    owner = account()
    assert client.put('/api/v1/color/profile', json=preference(), headers=owner).status_code == 200
    added = client.post('/api/v1/color/favorites', json={'name': 'Ivory', 'hex': '#FFF1D6'}, headers=owner)
    assert added.status_code == 201
    assert len(added.json()) == 2
    assert client.post('/api/v1/color/favorites', json={'name': 'Ivory', 'hex': '#FFF1D6'}, headers=owner).json() == added.json()
    removed = client.delete('/api/v1/color/favorites/%23FFF1D6', headers=owner)
    assert removed.status_code == 200
    assert len(removed.json()) == 1
    assert client.delete('/api/v1/color/favorites/%23FFF1D6', headers=owner).status_code == 404


def test_color_table_migration_is_additive_and_idempotent():
    assert upgrade_color_preferences(engine) is True
    assert upgrade_color_preferences(engine) is True
    assert 'colorpreference' in inspect(engine).get_table_names()
