# Backend

FastAPI service for authentication, owner-scoped records, tailoring workflow, garment vision, beauty/colour studios and AppLink integrations.

## Layout

```text
app/main.py              application setup and route installation
app/config.py            .env loading and feature flags
app/vision.py            garment AI providers
app/vision_api.py        vision jobs, reviews and consent
app/applink.py           AppLink clients and subscription manager
app/subscription_*.py    subscription API, lifecycle, preferences, webhook
app/tailoring*.py        tailoring requests and PDF output
app/*_api.py             studio and channel APIs
scripts/                 operational and evaluation scripts
tests/                   pytest contract/integration tests
```

## Run

```powershell
.\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Configuration comes from process variables or a repository/backend `.env`. Process values win. Local SQLite is the default; set `DATABASE_URL` for PostgreSQL.

## Test

```powershell
.\.venv\Scripts\python -m pytest -q
```

## Relevant docs

- [Garment AI](../docs/ai/GARMENT_AI.md)
- [AppLink integration](../docs/applink/APPLINK_INTEGRATION.md)
- [AppLink environment reference](../docs/applink/APPLINK_ENV_TEMPLATE.md)
- [PostgreSQL migration](../docs/operations/POSTGRESQL_MIGRATION.md)
