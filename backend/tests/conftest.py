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


@pytest.fixture(autouse=True)
def no_live_ai(monkeypatch):
    # A developer .env may contain real provider keys; tests must opt in explicitly.
    for key in ['VISION_PROVIDER', 'VISION_REMOTE_URL', 'VISION_REMOTE_TOKEN', 'VISION_REMOTE_MODEL',
                'VISION_LOCAL_URL', 'VISION_LOCAL_MODEL', 'VISION_MODEL_DIR', 'VISION_DEVICE',
                'VISION_QUANTIZATION', 'GROQ_API_KEY', 'XAI_API_KEY', 'GROK_API_KEY',
                'GEMINI_API_KEY', 'VISION_API_KEY', 'OPENAI_API_KEY']:
        monkeypatch.delenv(key, raising=False)

@pytest.fixture(scope='session', autouse=True)
def database_lifecycle():
    yield
    from app.main import app, engine
    app.dependency_overrides.clear()
    engine.dispose()
    TEST_DIR.cleanup()
