"""Private personal-color preferences; no image analysis or external provider calls."""
import json
import secrets
from datetime import datetime, timezone
from typing import Literal

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, StrictBool
from sqlmodel import SQLModel, Session, select, Field as SQLField

FAMILIES = {
    'Spring': ('Light Spring', 'Warm Spring', 'Bright Spring'),
    'Summer': ('Light Summer', 'Cool Summer', 'Soft Summer'),
    'Autumn': ('Soft Autumn', 'Warm Autumn', 'Deep Autumn'),
    'Winter': ('Deep Winter', 'Cool Winter', 'Bright Winter'),
}
SUBTYPES = tuple(subtype for group in FAMILIES.values() for subtype in group)
SOURCE_URL = 'https://coloranalyzerquiz.com/seasonal-color-palettes'
CAVEAT = 'Seasonal palettes are styling frameworks, not scientific undertone or skin-tone classifications. Camera lighting, white balance and makeup affect appearance.'


def now():
    return datetime.now(timezone.utc).isoformat()


class ColorPreference(SQLModel, table=True):
    __tablename__ = 'colorpreference'
    id: str = SQLField(default_factory=lambda: secrets.token_hex(12), primary_key=True)
    owner: str = SQLField(index=True, unique=True)
    subtype: str
    family: str
    colors: str
    favorites: str
    notes: str = ''
    source: str = 'manual'
    source_url: str = SOURCE_URL
    caveat: str = CAVEAT
    updated: str


class ColorItem(BaseModel):
    model_config = ConfigDict(extra='forbid')
    name: str = Field(min_length=1, max_length=60)
    hex: str = Field(pattern=r'^#[0-9a-fA-F]{6}$')


class ColorPreferenceRequest(BaseModel):
    model_config = ConfigDict(extra='forbid')
    subtype: Literal['Light Spring', 'Warm Spring', 'Bright Spring', 'Light Summer', 'Cool Summer', 'Soft Summer', 'Soft Autumn', 'Warm Autumn', 'Deep Autumn', 'Deep Winter', 'Cool Winter', 'Bright Winter']
    family: Literal['Spring', 'Summer', 'Autumn', 'Winter']
    colors: list[ColorItem] = Field(min_length=1, max_length=24)
    favorites: list[ColorItem] = Field(max_length=24)
    notes: str = Field(default='', max_length=500)
    source: Literal['manual', 'comparison'] = 'manual'
    acknowledgement: StrictBool


def family_for(subtype: str) -> str:
    for family, members in FAMILIES.items():
        if subtype in members:
            return family
    raise HTTPException(422, 'Unknown seasonal subtype')


def public(row: ColorPreference):
    return {
        'id': row.id,
        'subtype': row.subtype,
        'family': row.family,
        'colors': json.loads(row.colors),
        'favorites': json.loads(row.favorites),
        'notes': row.notes,
        'source': row.source,
        'source_url': row.source_url,
        'caveat': row.caveat,
        'updated': row.updated,
    }


def install_color_routes(app, Owner, engine):
    def current(owner, required=True):
        with Session(engine) as session:
            row = session.exec(select(ColorPreference).where(ColorPreference.owner == owner)).first()
            if not row and required:
                raise HTTPException(404, 'Color preferences not found')
            return row

    def update(owner, body):
        family = family_for(body.subtype)
        if body.family != family:
            raise HTTPException(422, 'Family must match the selected seasonal subtype')
        if not body.acknowledgement:
            raise HTTPException(422, 'Confirm that palettes are styling frameworks, not classifications')
        colors = [item.model_dump() for item in body.colors]
        favorites = [item.model_dump() for item in body.favorites]
        if not any(color in favorites for color in colors):
            raise HTTPException(422, 'Choose at least one favorite from the selected palette')
        with Session(engine) as session:
            row = session.exec(select(ColorPreference).where(ColorPreference.owner == owner)).first()
            if row:
                row.subtype = body.subtype
                row.family = family
                row.colors = json.dumps(colors)
                row.favorites = json.dumps(favorites)
                row.notes = body.notes
                row.source = body.source
                row.source_url = SOURCE_URL
                row.caveat = CAVEAT
                row.updated = now()
            else:
                row = ColorPreference(
                    owner=owner,
                    subtype=body.subtype,
                    family=family,
                    colors=json.dumps(colors),
                    favorites=json.dumps(favorites),
                    notes=body.notes,
                    source=body.source,
                    source_url=SOURCE_URL,
                    caveat=CAVEAT,
                    updated=now(),
                )
            session.add(row)
            session.commit()
            session.refresh(row)
            return public(row)

    @app.get('/api/v1/color/status')
    def status():
        return {
            'family_count': len(FAMILIES),
            'subtypes': list(SUBTYPES),
            'source_url': SOURCE_URL,
            'caveat': CAVEAT,
            'analysis': 'Manual comparisons only; no automated undertone or season classification.',
        }

    @app.get('/api/v1/color/profile')
    def profile(owner: Owner):
        row = current(owner, required=False)
        return public(row) if row else None

    @app.put('/api/v1/color/profile')
    def save_profile(body: ColorPreferenceRequest, owner: Owner):
        return update(owner, body)

    @app.delete('/api/v1/color/profile')
    def delete_profile(owner: Owner):
        row = current(owner)
        with Session(engine) as session:
            stored = session.get(ColorPreference, row.id)
            if not stored or stored.owner != owner:
                raise HTTPException(404, 'Color preferences not found')
            session.delete(stored)
            session.commit()
        return {'status': 'deleted'}

    @app.get('/api/v1/color/favorites')
    def favorites(owner: Owner):
        row = current(owner, required=False)
        return json.loads(row.favorites) if row else []

    @app.post('/api/v1/color/favorites', status_code=201)
    def add_favorite(body: ColorItem, owner: Owner):
        row = current(owner)
        items = json.loads(row.favorites)
        item = body.model_dump()
        if item not in items:
            if len(items) >= 24:
                raise HTTPException(422, 'Favorite color limit reached')
            items.append(item)
        with Session(engine) as session:
            stored = session.get(ColorPreference, row.id)
            if not stored or stored.owner != owner:
                raise HTTPException(404, 'Color preferences not found')
            stored.favorites = json.dumps(items)
            stored.updated = now()
            session.add(stored)
            session.commit()
        return items

    @app.delete('/api/v1/color/favorites/{shade}')
    def delete_favorite(shade: str, owner: Owner):
        ColorItem(name='Favorite', hex='#' + shade.lstrip('#'))
        row = current(owner)
        items = json.loads(row.favorites)
        remaining = [item for item in items if item['hex'].lower() != '#' + shade.lstrip('#').lower()]
        if len(remaining) == len(items):
            raise HTTPException(404, 'Favorite color not found')
        with Session(engine) as session:
            stored = session.get(ColorPreference, row.id)
            if not stored or stored.owner != owner:
                raise HTTPException(404, 'Color preferences not found')
            stored.favorites = json.dumps(remaining)
            stored.updated = now()
            session.add(stored)
            session.commit()
        return remaining
