"""Environment precedence checks; all credentials are artificial fixtures."""
import os

import pytest

from app import config
from app.applink import ApplinkSmsProvider, ApplinkSubscriptionManager


@pytest.fixture
def env_files(tmp_path, monkeypatch):
    backend = tmp_path / 'backend'
    backend.mkdir()
    monkeypatch.setattr(config, 'ROOT', tmp_path)
    monkeypatch.setattr(config, 'BACKEND', backend)
    monkeypatch.delenv('ENV_FILE', raising=False)
    # Track values installed by load_env so they cannot escape this fixture.
    for key in ['APPLINK_APP_ID', 'APPLINK_PASSWORD', 'APPLINK_API_KEY',
                'APPLINK_SMS_ENABLED', 'APPLINK_ALLOWED_RECIPIENTS', 'CONFIG_TEST_VALUE']:
        monkeypatch.setenv(key, '')
        monkeypatch.delenv(key)
    return tmp_path


def test_local_applink_file_reaches_all_providers(env_files):
    (env_files / '.env.applink.local').write_text(
        'APPLINK_APP_ID=APP_FIXTURE\nAPPLINK_PASSWORD=\n'
        'APPLINK_API_KEY=fixture-key\nAPPLINK_ALLOWED_RECIPIENTS=+8801912345678\n'
        'CONFIG_TEST_VALUE=must-not-load\n', encoding='utf-8')
    (env_files / '.env').write_text('APPLINK_APP_ID=APP_OLD\nCONFIG_TEST_VALUE=root\n')
    config.load_env()
    sms = ApplinkSmsProvider()
    assert sms.application_id == 'APP_FIXTURE'
    assert sms.password == 'fixture-key'
    assert sms.status()['can_send']
    assert ApplinkSubscriptionManager().password == 'fixture-key'
    assert os.environ['CONFIG_TEST_VALUE'] == 'root'


def test_hosting_variables_and_explicit_disable_win(env_files, monkeypatch):
    (env_files / '.env.applink.local').write_text(
        'APPLINK_APP_ID=APP_LOCAL\nAPPLINK_PASSWORD=local-key\nAPPLINK_SMS_ENABLED=true\n')
    monkeypatch.setenv('APPLINK_APP_ID', 'APP_HOSTED')
    monkeypatch.setenv('APPLINK_API_KEY', 'hosted-key')
    monkeypatch.setenv('APPLINK_SMS_ENABLED', 'false')
    config.load_env()
    assert ApplinkSmsProvider().application_id == 'APP_HOSTED'
    assert ApplinkSmsProvider().password == 'hosted-key'
    assert not ApplinkSmsProvider().status()['enabled']


def test_custom_file_and_canonical_password_take_priority(env_files, monkeypatch):
    custom = env_files / 'custom.env'
    custom.write_text('APPLINK_APP_ID=APP_CUSTOM\nAPPLINK_PASSWORD=canonical\nAPPLINK_API_KEY=alias\n')
    (env_files / '.env.applink.local').write_text('APPLINK_APP_ID=APP_LOCAL\nAPPLINK_PASSWORD=local\n')
    monkeypatch.setenv('ENV_FILE', str(custom))
    config.load_env()
    assert ApplinkSmsProvider().application_id == 'APP_CUSTOM'
    assert ApplinkSmsProvider().password == 'canonical'
