"""Shared environment configuration.

Local .env files drive development; hosted deployments use process variables. Process
variables always win over file values, so platform secrets (Render, CI) keep
priority. Flags that are left unset follow credential presence, which means
adding application credentials is enough to activate the chosen AppLink
services without editing code.
"""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BACKEND = Path(__file__).resolve().parents[1]

TRUE_VALUES = frozenset({'true', '1', 'yes', 'on'})
FALSE_VALUES = frozenset({'false', '0', 'no', 'off'})


def _read_env(path):
    values = {}
    try:
        lines = path.read_text(encoding='utf-8-sig').splitlines()
    except (OSError, UnicodeError):
        return values
    for raw in lines:
        line = raw.strip()
        if not line or line.startswith('#'):
            continue
        if line.startswith('export '):
            line = line[len('export '):].strip()
        if '=' not in line:
            continue
        key, value = line.split('=', 1)
        key = key.strip()
        if not key or not key.replace('_', '').isalnum():
            continue
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in ('"', "'"):
            value = value[1:-1]
            if value and value[0] == '"':
                value = value.replace('\\n', '\n').replace('\\t', '\t')
        elif ' #' in value:
            value = value.split(' #', 1)[0].strip()
        values[key] = value
    return values


def load_env():
    """Populate os.environ from .env without ever overriding a real process value."""
    # Normalize the portal's API-key name before reading any local defaults.
    # AppLink sends this value in the JSON `password` field for every channel.
    if not os.getenv('APPLINK_PASSWORD') and os.getenv('APPLINK_API_KEY'):
        os.environ['APPLINK_PASSWORD'] = os.environ['APPLINK_API_KEY']
    sources = []
    custom = os.getenv('ENV_FILE', '').strip()
    if custom:
        sources.append((Path(custom), False))
    sources.extend(((ROOT / '.env.applink.local', True),
                    (ROOT / '.env', False), (BACKEND / '.env', False)))
    for path, applink_only in sources:
        if path.is_file():
            values = _read_env(path)
            if not values.get('APPLINK_PASSWORD') and values.get('APPLINK_API_KEY'):
                values['APPLINK_PASSWORD'] = values['APPLINK_API_KEY']
            for key, value in values.items():
                if applink_only and not key.startswith('APPLINK_'):
                    continue
                os.environ.setdefault(key, value)


def credentials_configured():
    app_id = os.getenv('APPLINK_APP_ID') or os.getenv('APPLINK_APPLICATION_ID') or ''
    return bool(app_id.strip() and (os.getenv('APPLINK_PASSWORD') or '').strip())


def enabled(name, *, auto_with_credentials=False):
    """Explicit flags win. Unset flags auto-enable with credentials when asked."""
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return auto_with_credentials and credentials_configured()
    return raw.strip().lower() in TRUE_VALUES


load_env()
