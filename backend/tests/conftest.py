"""Isolate every test module from the user's persistent database and photos."""
import os
import tempfile
from pathlib import Path

import pytest

TEST_DIR = tempfile.TemporaryDirectory()
os.environ['DATABASE_URL'] = 'sqlite:///' + str(Path(TEST_DIR.name) / 'test.db')
os.environ['UPLOAD_DIR'] = str(Path(TEST_DIR.name) / 'uploads')


@pytest.fixture(autouse=True)
def no_live_applink(monkeypatch):
    # Never inherit live credentials/flags from a developer or CI environment.
    for key in list(os.environ):
        if key.startswith('APPLINK_'):
            monkeypatch.delenv(key, raising=False)

@pytest.fixture(scope='session', autouse=True)
def database_lifecycle():
    yield
    from app.main import app, engine
    app.dependency_overrides.clear()
    engine.dispose()
    TEST_DIR.cleanup()
