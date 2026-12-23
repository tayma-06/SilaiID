# SilaiID

Bangladesh-first tailoring software: turn a garment inspiration into a structured design, apply approved measurements, and produce an immutable tailoring specification for a neighbourhood tailor.

- Live app: <https://silaiid.vercel.app>
- Live API: <https://silaiid-api.onrender.com>
- API health: <https://silaiid-api.onrender.com/api/v1/health>
- Documentation index: [docs/README.md](docs/README.md)
- Demo Video: <https://youtu.be/p2D7833FwEs?si=we0GccpPPr9dj6Nv>

## What it does

- **Garment analysis** - upload a private inspiration photo and receive editable attribute suggestions from a hosted multimodal model, a local Qwen server, or manual entry.
- **Photo measurements** - estimate visible lengths and circumferences in the browser. The photos stay on the device.
- **Design studio** - edit neckline, sleeve, silhouette, colour and decoration with a responsive SVG preview.
- **Tailoring workflow** - approve measurements, create immutable design versions, and download a tailor-ready PDF.
- **AppLink** - consented SMS, inbound replies, subscription preferences and activate/cancel lifecycle actions. USSD and CaaS adapters are available behind explicit flags.
- **Fashion studios** - personal colour, a six-layer makeup preview (lips, blush, eyeshadow, eyeliner, highlighter, contour), complete-my-look styling boards and an isolated research try-on experiment.

## Live deployment

The Next.js frontend runs on Vercel and the FastAPI backend runs on Render.

| Setting | Value |
|---|---|
| Frontend | `https://silaiid.vercel.app` |
| Backend | `https://silaiid-api.onrender.com` |
| Browser API base | `NEXT_PUBLIC_API_URL=https://silaiid-api.onrender.com` |
| Backend CORS | `CORS_ORIGINS=https://silaiid.vercel.app` |

Health reports the active AI and SMS providers. After a hosted-AI deployment it should report `ai_provider":"hosted"`; `manual` means no hosted key is active on that service. `sms_configured` is separate from `sms_enabled`.

## Architecture

| Area | Main technologies |
|---|---|
| Frontend | Next.js 16, React 19, TypeScript, CSS, MediaPipe, Three.js |
| Backend | FastAPI, SQLModel, Pydantic, httpx, ReportLab |
| Data | SQLite locally; PostgreSQL for deployment |
| AI | Hosted Groq/Grok/Gemini/OpenAI adapters; local Qwen via llama.cpp or PyTorch; manual fallback |
| Integrations | AppLink SMS, USSD, CaaS and subscription APIs |
| Deployment | Vercel frontend, Render backend, Docker |

Garment images are sent only after per-image consent to the exact destination shown in the UI. Provider keys stay server-side.

## Repository layout

```text
backend/       FastAPI app, providers, AppLink adapters, tests and scripts
frontend/      Next.js app, components, browser libraries, tests and E2E specs
data/          Dataset templates and dated evaluation evidence
docs/          Categorised product, AppLink, AI, operations and archive docs
experiments/   Isolated research code; not part of the production path
Dockerfile     Backend container
compose.yaml   Local PostgreSQL
render.yaml    Render Blueprint
```

## Quick start

Requirements: Python 3.11+, Node.js 20.9+ and npm.

```powershell
python -m venv backend/.venv
backend/.venv/Scripts/python -m pip install -r backend/requirements.txt
cd frontend
npm install
npm run setup:beauty-assets
```

Copy `.env.example` to `.env` in the repository root or `backend/`. Process environment variables always win over file values. For local UI work without a model, set `VISION_PROVIDER=manual`; to use hosted AI, add one provider key.

AppLink settings can stay in the ignored root `.env.applink.local` file. The backend loads its `APPLINK_*` values before `.env`; an explicit `ENV_FILE` and hosting/process variables take priority. The portal's `APPLINK_API_KEY` is accepted as `APPLINK_PASSWORD` when no password is supplied. Restart the backend after changing local settings. Render uses its saved environment variables and needs a deploy after updates.

Terminal 1 - API:

```powershell
cd backend
.\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Terminal 2 - web app:

```powershell
cd frontend
npm run dev
```

Open <http://127.0.0.1:3000>. API docs are at <http://127.0.0.1:8000/docs>.

### Optional local AI

The verified local route uses llama.cpp with Vulkan:

```powershell
& .\backend\scripts\start_local_vision.ps1
```

Then set `VISION_PROVIDER=local-server` for the API. See [docs/ai/GARMENT_AI.md](docs/ai/GARMENT_AI.md) for model sizes, licensing and the PyTorch alternative.

## Verification

```powershell
cd backend
.\.venv\Scripts\python -m pytest -q

cd ../frontend
npm test
npm run typecheck
npm run build
```

Playwright specs are in `frontend/e2e/` and run with `npm run test:e2e` when the app and API are running. Dated evidence lives in the docs index; run the commands for current counts.

## Deployment

### Render

`render.yaml` describes the API service, PostgreSQL database and upload disk. Secrets use `sync: false`, so set them in the Render dashboard and redeploy. Hosted AI accepts, in priority order:

1. `GROQ_API_KEY`
2. `XAI_API_KEY` or `GROK_API_KEY`
3. `GEMINI_API_KEY` or `VISION_API_KEY`
4. `OPENAI_API_KEY`

Set `VISION_PROVIDER=hosted`, one of those keys, and `CORS_ORIGINS` to the Vercel origin. `VISION_REMOTE_MODEL` is applied only to Gemini. See [docs/applink/APPLINK_ENV_TEMPLATE.md](docs/applink/APPLINK_ENV_TEMPLATE.md). A free Render instance sleeps after inactivity; the first request can return `502` for roughly 30-60 seconds while it wakes. Retry before treating it as an outage.

### Vercel

Use `frontend` as the root directory and set `NEXT_PUBLIC_API_URL` to the Render HTTPS origin. Rebuild after changing it. The backend `CORS_ORIGINS` must include the Vercel origin.

## Data, privacy and deliberate limits

- Local SQLite is the zero-configuration default; PostgreSQL is supported through `DATABASE_URL`.
- Uploaded inspiration images are validated, metadata-stripped and owner-scoped. Photo-measurement images stay in the browser.
- AppLink credentials belong on the backend only. Do not commit real keys, tokens or phone numbers.
- The legacy SMS preview is simulated. A live AppLink transaction is claimed only with dated evidence; see [docs/applink/APPLINK_INTEGRATION.md](docs/applink/APPLINK_INTEGRATION.md).
- Research try-on stays isolated because its human parser is non-commercial. No model is trained or fine-tuned here.
- The PDF uses standard Latin fonts; Bangla shaping needs a tested font pipeline.
- Preview geometry is illustrative and does not simulate physical fit. Verify measurements with a tape before cutting fabric.

## Documentation and contributing

- [Documentation index](docs/README.md)
- [Contributing guide](CONTRIBUTING.md)
- [Security policy](SECURITY.md)
- [Backend guide](backend/README.md)
- [Frontend guide](frontend/README.md)
- [Data guide](data/README.md)

No license file is included yet; add one before redistributing the code.
