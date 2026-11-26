"""Idempotent additive migrations. Existing records are never rewritten."""
from sqlalchemy import inspect

from .color_api import ColorPreference


def upgrade_color_preferences(engine):
    ColorPreference.__table__.create(bind=engine, checkfirst=True)
    return 'colorpreference' in inspect(engine).get_table_names()


def downgrade_color_preferences(engine):
    if 'colorpreference' in inspect(engine).get_table_names():
        ColorPreference.__table__.drop(bind=engine, checkfirst=True)
    return 'colorpreference' not in inspect(engine).get_table_names()
