# silaiD / SilaiID

A Bangladesh-first tailoring MVP based on the supplied development handbook. Turn garment inspiration into a structured design, apply approved measurements, and download an immutable version of a tailoring specification.

## Run locally (Windows / PowerShell)

Requires Node.js 20.9+ and Python 3.11+. Dependencies are installed in this checkout.

Terminal 1 (local AI; completed model downloads are reused):

```powershell
& .\backend\scripts\start_local_vision.ps1
```

Terminal 2:

```powershell
cd backend
$env:VISION_PROVIDER='local-server'
.\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Terminal 3:

```powershell
cd frontend
npm run dev
```

Open http://127.0.0.1:3000. API documentation: http://127.0.0.1:8000/docs.

For a fresh checkout:

```powershell
python -m venv backend/.venv
backend/.venv/Scripts/python -m pip install -r backend/requirements.txt
cd frontend
npm install
npm run setup:beauty-assets
```

If Windows cannot bootstrap pip in the virtual environment, use the host pip to target it:

```powershell
python -m pip --python D:\GitHubProjects\SilaiID\backend\.venv\Scripts\python.exe install -r backend/requirements.txt
```

## Measure from a photo

Open **Measure from photo** on the home screen. You can try the example pair without an account. For your own measurements, enter your height in centimeters or inches and add a full-length front photo. Stand barefoot against a plain wall with the camera level at waist height. Keep your arms clear of your sides. A side photo with arms held forward lets the tool estimate bust, waist and hip circumferences.

- Choose **My body & preferred lengths** for your SilaiID. Check the shoulder and sleeve guides and mark the desired hem. Drag a point or use the arrow keys to adjust it. Shift and an arrow move it ten pixels.
- Choose **Copy a garment I’m wearing** to mark the actual seams, cuff and hem. The results go into the current design’s finished dimensions in centimeters. Check hidden folds and ease separately.
- Review the values and fill any gaps with a tape. Copy or download the text for an online tailor. Saving a complete SilaiID and confirming a design includes the photo estimate labels in the tailoring PDF.

The photos stay in the browser and are released when you clear them or leave the tool. Automatic guides use a locally served pose model and WebGL 2. Manual marking also works without the model. Each image has its own height scale. Visible lengths are projected in 2D, and circumferences use an ellipse approximation from the front and side outlines. These estimates have no validated accuracy guarantee. Verify all values with a tape before cutting fabric.

## Try the workflow

1. Create an account using the top-right avatar.
2. Open **My SilaiID**, enter your measurements, choose cm or inches, approve, and save.
3. Create a design. Optionally upload a private JPEG, PNG, or WebP reference. Request garment analysis if the configured provider is available; edit and approve the suggestions before applying them. Manual editing remains available.
4. Select garment attributes in the studio. The SVG illustration responds to neckline, sleeve length, silhouette, color, and decoration choices.
5. Review the selections and choose a measurement version. Confirm to create a new design version.
6. Download the tailoring-card PDF. Previous confirmed versions remain downloadable after edits.
7. Optionally simulate an SMS notification, then record feedback in **Fit history**.

There is no seeded personal data or default password. Register separate accounts to verify data isolation. Sessions are stored in the current browser tab, expire after seven days, and are revoked on sign-out.

## Implemented

- Responsive Next.js / TypeScript interface with workspace, design library, studio, profile history, and fit feedback.
- FastAPI APIs with persistent SQLModel records, password hashing using scrypt, opaque hashed session tokens, and ownership checks.
- Immutable confirmed design and measurement snapshots; cm storage with inches conversion.
- Validated private image uploads, EXIF orientation normalization, metadata stripping, size and pixel limits.
- ReportLab PDF output with confirmed garment details, body measurements versus preferred garment dimensions, notes, and a tailor checklist.
- Consent-required SMS simulation, idempotency key handling, and notification history. No messages are sent by the legacy simulator.
- AppLink SMS workflow with exact-preview approval, delivery receipts, tailor replies and one-attempt-per-phase customer updates.
- AppLink subscription preferences, observed status callbacks, consented lifecycle activation/cancellation and charging records.
- Integration tests for the main workflow, historical snapshots, private uploads, authentication, validation, SMS and subscription lifecycle.

## Database

SQLite is the zero-configuration local default (`backend/silaiid.db`). For PostgreSQL:

```powershell
docker compose up -d
$env:DATABASE_URL='postgresql+psycopg://silaiid:silaiid@localhost:5432/silaiid'
cd backend
.\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Set environment variables in the process or save a copy of `.env.example` as `.env` in the repository root or `backend/`. The file is loaded at startup and never overrides real process variables. The initial schema is created at startup. Records use a generic owner-scoped JSON envelope for this MVP; dedicated relational tables and Alembic migrations are follow-up work before production.

## Deploy (Vercel frontend + Render backend)

The release candidate prepares the entire FastAPI backend for Render and the Next.js frontend for Vercel. Configuration comes from process variables or a root/`backend` `.env`, with process variables taking priority. Adding `APPLINK_APP_ID` and `APPLINK_PASSWORD` enables SMS, inbound replies, subscription reporting and subscription lifecycle automatically; an explicit flag overrides that default. CaaS and USSD keep separate opt-in flags. Deploying the handlers does not by itself provision a service or guarantee delivery.

See [the implementation audit and verification results](docs/APPLINK_RELEASE_AUDIT.md) and [complete Render environment, Vercel settings and AppLink callback URLs](docs/APPLINK_ENV_TEMPLATE.md). The proposed Render Blueprint uses PostgreSQL and a persistent upload disk on paid plans, with automatic deployment off; the plans and any migration of existing data need approval before applying it. Existing uploads must be backed up and copied to /var/data/uploads before changing the upload path.

Vercel uses root directory frontend, npm ci, and npm run setup:beauty-assets && npm run build. Set `NEXT_PUBLIC_API_URL` to the actual Render HTTPS origin so the browser calls the API directly and avoids the Vercel rewrite hop; rebuild when it changes. `API_URL` remains only the local rewrite fallback, and the backend's `CORS_ORIGINS` must allow the Vercel origin. No AppLink credentials belong on the frontend. For the documented Gemini deployment, set Render `VISION_PROVIDER=hosted`, `GEMINI_API_KEY`, `VISION_REMOTE_MODEL=gemini-3.5-flash-lite` and `CORS_ORIGINS=<Vercel origin>`, then redeploy; set Vercel `NEXT_PUBLIC_API_URL=https://silaiid-api.onrender.com` and redeploy. Verify `https://silaiid-api.onrender.com/api/v1/health` reports `ai_provider=hosted`. Cloud AI also accepts `GROQ_API_KEY` or `XAI_API_KEY`/`GROK_API_KEY` ahead of Gemini; research try-on stays disabled until a separate GPU worker is available.

## Verify

```powershell
cd backend
.\.venv\Scripts\python -m pytest -q
cd ../frontend
npm run typecheck
npm run build
# With the API, frontend and local AI server running:
$env:RUN_REAL_VISION_TESTS='1'
npm run test:real
```

## Deliberate limits

This is a local functional MVP, not the entire long-term roadmap. Garment analysis now has a hosted multimodal adapter, a real local Qwen inference adapter, an explicitly configured remote GPU adapter, and **manual fallback**. The verified local route uses llama.cpp Vulkan with completed, SHA-256-verified GGUF model/projector files in this checkout; it does not require PyTorch. Remote images are sent only after per-image opt-in for the configured destination. See [Garment AI setup and verification](docs/GARMENT_AI.md) for actual execution evidence and limitations; API test doubles are not evidence of real inference. No model is trained or fine-tuned. The legacy SMS preview is explicitly simulated. The AppLink workflow has guarded real adapters and mocked test coverage; a live transaction is only attempted with real credentials and explicit user consent, and none is claimed here. Preview geometry is illustrative; it does not simulate physical fit. The PDF uses ReportLab's standard Latin fonts; Bangla shaping and full Unicode output need a tested font/rendering pipeline before Bangla PDFs are supported.

Production work still includes email verification/recovery, rate limits, stronger server-side sessions/cookies, account deletion and export, object-storage lifecycle management, migrations, provider integration, observability, and deployment. Do not expose this development server publicly. Google Fonts is optional; system font fallbacks work without it.

## Data collection

`data/taxonomy.json`, `data/annotations.csv`, and `data/permissions.csv` provide starter structures for a consented garment dataset. They contain no scraped images or personal records. Dataset training, evaluation, proposal, and demo video remain separate research/project deliverables.

## Full product scope and garment AI

silaiD is the wider fashion, beauty, styling, wardrobe and tailoring platform. SilaiID is its measurement/fitting identity. [Repository audit and full product roadmap](docs/FULL_PRODUCT_ROADMAP.md) records what exists, what is simulated, hardware, database design and the five milestones. Milestone 1 extends the original app without replacing users, SQLite data, saved designs or tailoring cards. Later studios are planned, not decorative or simulated AI features.

## Real inference verification

Real RTX 5050 GPU inference and the React/API/review/save/PDF workflow passed. Backend: 12 tests; live React integration: 1 test; TypeScript and production build passed. The ten-image evaluation exposed limited accuracy, so suggestions require correction and approval. See [execution evidence, licensing and exact commands](docs/REAL_INFERENCE_REPORT.md). Native browser visual acceptance remains outstanding because no browser surface was available.

## Applink SMS integration

The review screen creates consented tailoring requests, previews the exact SMS, and separates gateway acceptance, delivery receipts and optional tailor responses. Live sending is restricted to approved recipients. The original simulator remains labeled and cannot send real messages. Phone-verification interfaces stay disabled because the documented AppLink OTP flow activates subscriptions.

Subscription preferences are local; activation and cancellation are separate, consented lifecycle actions that call `/subscription/send`, with charging records read from `/subscription/getSubscriberChargingInfo`. A verified subscriber binding is required, full numbers never reach the browser, and AppLink owns recurring charging. Adding credentials enables these services; no live delivery or billing is claimed until a real transaction is executed.

See [setup, allowed host IPs and the unsent support draft](docs/APPLINK_SETUP.md) and [implementation, configuration and live-test requirements](docs/APPLINK_INTEGRATION.md). No real SMS/API transaction is claimed: application credentials, provisioning and explicit test approval are still required. DNS/TLS reachability was checked without an API call. Regression results after integration: 89 backend tests (including 11 outbound subscription-notifier and 14 inbound Subscriber Notification callback tests, all mocked) and 23 frontend tests passed (1 opt-in real-model test skipped), plus TypeScript typecheck and production build. Do not push, enable billing, or send a real message without explicit approval.
