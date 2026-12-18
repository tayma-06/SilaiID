# SilaiID implementation audit and handbook

Audit date: 26 November 2026. Repository: `D:\GitHubProjects\SilaiID`. This is a read-only audit of the current working tree except for the two audit files it creates. No commit, push, reset, rebase, amend, SMS, OTP, paid call, model download, private-image transfer, or repeated GPU inference was performed.

## A. Audit contract and evidence rules

- This report treats source code, tests, local evidence files, and documented run outputs as evidence; roadmap language alone is not evidence of implementation.
- Required state vocabulary is `implemented`, `partial`, `experimental`, `blocked`, `planned`, and `unknown`.
- `implemented` means real persisted behavior and relevant acceptance evidence exist within a stated boundary. It does not mean commercial, production, native, or worldwide readiness unless separately proven.
- `partial` means a usable subset exists, but the full module journey, platform, assets, or acceptance evidence remains incomplete.
- `experimental` means genuine inference or research behavior exists, but quality, licensing, reproducibility, or productization gates remain.
- `blocked` means source exists but a precise permission, provisioning, license, runtime, or infrastructure condition prevents the required live behavior.
- `planned` means the requirement is in scope but no working implementation of the journey was found.
- `unknown` is used only where evidence is contradictory, missing, or requires inspection that was outside this audit boundary.
- Mock tests, contract doubles, screenshots, direct inference reports, and live handset results are separate evidence classes and are labeled as such.
- Private image contents, personal measurements, bearer tokens, passwords, and `.env` values are intentionally omitted.

## B. Repository snapshot and preservation

- Branch is `main`; remote `origin` is `https://github.com/tayma-06/SilaiID.git` with fetch/push configured.
- Latest local commits: `3f55b5b Add blueprint scope, saved fit visualization and verified local try-on research`, `b64a5d7 feat: prepare AppQuest submission readiness`, `336bd20 feat: add approval-gated Applink tailoring request integration`, `3a3bc7c feat: verify real local GPU garment inference and evaluation`, `0aa4425 feat: preserve tailoring MVP and integrate garment vision providers`.
- The audit is of a dirty working tree: existing tracked changes and untracked B1/B2/B3/B4 source remain preserved. Do not discard this working tree as if it were committed state.
- Key modified tracked files include `backend/app/main.py`, `backend/app/vision_api.py`, `backend/tests/test_applink.py`, `docs/product/FEATURE_MATRIX.md`, `docs/product/IMPLEMENTATION_ROADMAP.md`, `docs/product/PRODUCT_SCOPE.md`, `frontend/app/page.tsx`, `frontend/package.json`, and `frontend/package-lock.json`.
- Key untracked source includes `backend/app/beauty_api.py`, `backend/app/color_api.py`, `backend/app/complete_look_api.py`, `backend/app/local_gpu.py`, `backend/app/migrations.py`, `backend/app/tryon_api.py`, `backend/scripts/prepare_b4_qa.py`, matching backend tests, `docs/ai/B3_TRYON.md`, B1/B2/B3/B4 frontend components, frontend tests, `frontend/e2e/`, `frontend/playwright.config.ts`, `frontend/public/`, and `frontend/scripts/`.
- `AGENTS.md` and `docs/UX_SPEC.md` are absent. The supplied UX document is `docs/product/UX_SPECIFICATION.md`.
- No `B1`, `B2`, or `B4` report file exists in `docs/`. B3 has `docs/ai/B3_TRYON.md`; B4 evidence is under ignored `tmp/b4-qa/`.
- `docs/product/PRODUCT_SCOPE.md:3` calls itself the authoritative product boundary. `docs/product/PRODUCT_SCOPE.md:55-63` adds the 2026-11-26 blueprint reconciliation and current release alignment.
- `docs/product/FEATURE_MATRIX.md` and `docs/product/IMPLEMENTATION_ROADMAP.md:72-74` contain older status language; the roadmap line saying B4 and Expo were not started is stale relative to the B4 source and evidence found here.

## C. Product scope and target journey

- Authoritative target journey: upload a dress, analyze, correct/approve, customize, try on, explore matching makeup, receive styling suggestions, save the look, and send approved tailoring instructions (`docs/product/PRODUCT_SCOPE.md:9`). Each stage must work independently.
- The locked scope contains 15 modules (`docs/product/PRODUCT_SCOPE.md:11-27`): measurement identity, garment recognition, visual customization, real try-on, makeup preview, seasonal color, foundation exploration, glasses/accessories, wardrobe, grounded LLM stylist, occasion planning, tailoring briefs/feedback, shop/discovery, real AppLink SMS/approved OTP, and Next.js plus Expo mobile.
- Target `Look`, `MediaAsset`, and `InferenceJob` entities are explicitly a future model, not the existing schema (`docs/product/PRODUCT_SCOPE.md:29-33`).
- Acceptance policy requires real inference for inference claims, separate labeling of mocks and live runs, and no promotion from code/UI appearance to implemented (`docs/product/PRODUCT_SCOPE.md:35-44`).
- Delivery constraints preserve existing data, APIs, measurements, design versions, PDFs, auth, and Qwen/Vulkan behavior; no paid GPU, SMS, OTP, external private-photo inference, deployment, or push without explicit approval (`docs/product/PRODUCT_SCOPE.md:46-52`).
- Intended website navigation from `docs/product/UX_SPECIFICATION.md:7-27` includes Workspace, Design Studio, My SilaiID, Personal Color Studio, Beauty & Accessories, My Closet, AI Stylist, Virtual Try-On, Shop & Discover, and Fit History. Actual navigation is narrower, described in section G.
- Intended mobile tabs are `Home | Design | Beauty | You` (`docs/product/UX_SPECIFICATION.md:29-39`). No native tab implementation exists.

## D. Architecture, routes, and storage

### Runtime and local runbook

- Backend requirements: FastAPI, Uvicorn, SQLModel/SQLAlchemy, psycopg, multipart, Pillow, ReportLab, httpx, and pytest (`backend/requirements.txt:1-9`).
- Optional vision dependencies are in `backend/requirements-vision.txt:1-5`; FASHN worker dependencies are isolated in `experiments/tryon/requirements.txt:1-12`.
- `pytest.ini:1-3` sets `pythonpath = backend` and `testpaths = backend/tests`.
- `compose.yaml:1-17` defines an optional loopback PostgreSQL 17 service and `postgres_data` volume; it is not production migration evidence.
- README loopback run sequence (`README.md:5-30`):
  - `& .\backend\scripts\start_local_vision.ps1`
  - `cd backend`
  - `$env:VISION_PROVIDER='local-server'`
  - `.\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000`
  - `cd frontend`
  - `npm run dev`
  - Open `http://127.0.0.1:3000`; API docs: `http://127.0.0.1:8000/docs`.
- B3 research additionally requires `$env:TRYON_RESEARCH_ENABLED='true'`, loopback uvicorn with `--no-proxy-headers`, and loop-only browser use (`docs/ai/B3_TRYON.md:7`, `:50`, `:71-88`). Do not expose that flag through a public reverse proxy.

### Persistence

- Main store is one SQLModel `Record` table with `id`, `owner`, `kind`, and JSON `payload` (`backend/app/main.py:34-38`); tables are created at `main.py:40`.
- Owner helpers enforce exact `owner` + `kind` matching (`backend/app/main.py:44-62`); bearer sessions are SHA-256 token IDs and passwords use scrypt (`main.py:64-97`).
- Existing record kinds include `user`, `session`, `measurement`, `inspiration`, `avatar`, `design`, `feedback`, `notification`, `ai_job`, `analysis_review`, `tailoring_request`, `beauty_photo`, `beauty_look`, `tryon_photo`, `tryon_job`, and `complete_look`.
- Dedicated `ColorPreference` table is additive and idempotent (`backend/app/color_api.py:26-38`, `backend/app/migrations.py:7-15`), called from `main.py:41`.
- Private file roots include inspiration images, `UPLOADS/beauty/photos`, `UPLOADS/beauty/previews`, `UPLOADS/tryon/persons`, `UPLOADS/tryon/permissions`, and `UPLOADS/tryon/jobs`.
- Interrupted `ai_job` and `tryon_job` are marked failed at startup (`main.py:284-301`); interrupted `tailoring_request` `sending` becomes `unknown`/`interrupted` (`backend/app/tailoring_api.py:26-34`). Background tasks are not a durable distributed queue (`docs/ai/B3_TRYON.md:54`).

### API inventory

| Method and path | Source | Purpose |
|---|---|---|
| `POST /api/v1/auth/{action}` | `backend/app/main.py:78` | Register/login; bearer session. |
| `GET /api/v1/health` | `backend/app/main.py:99` | Health, AI provider, SMS provider. |
| `POST /api/v1/session/logout` | `backend/app/main.py:102` | Revoke current session. |
| `GET|POST /api/v1/profiles` | `backend/app/main.py:123`, `:126` | Versioned measurement records. |
| `POST /api/v1/inspirations` | `backend/app/main.py:136` | Private inspiration upload. |
| `GET /api/v1/inspirations/{id}/image` | `backend/app/main.py:148` | Owned inspiration image. |
| `GET|POST /api/v1/avatars` | `backend/app/main.py:157`, `:161` | Saved approximate avatar settings. |
| `GET|POST /api/v1/designs` | `backend/app/main.py:209`, `:212` | Design list/create. |
| `PATCH /api/v1/designs/{id}` | `backend/app/main.py:217` | Edit owned design; return to draft. |
| `POST /api/v1/designs/{id}/confirm` | `backend/app/main.py:228` | Snapshot measurements into a version. |
| `GET /api/v1/designs/{id}/brief.pdf` | `backend/app/main.py:235` | Versioned tailoring specification PDF. |
| `POST /api/v1/designs/{id}/feedback`, `GET /api/v1/feedback` | `backend/app/main.py:252`, `:258` | Structured fit feedback. |
| `POST /api/v1/designs/{id}/share`, `GET /api/v1/notifications` | `backend/app/main.py:266`, `:274` | Legacy simulated sharing notification. |
| Beauty status/photos/looks | `backend/app/beauty_api.py:104-194` | B1 browser-side landmark preview metadata, private photos/looks, delete. |
| Color status/profile/favorites | `backend/app/color_api.py:128-198` | B2 manual palette status, profile, favorites. |
| Vision status/analyze/job/review | `backend/app/vision_api.py:27-93` | Qwen job queue, owner checks, reviewed attribute persistence. |
| Try-on status/garments/photos/jobs/media | `backend/app/tryon_api.py:184-425` | Local-gated B3 research workflow and privacy erasure. |
| SMS status/tailoring requests/callbacks/phone verification | `backend/app/tailoring_api.py:95-256` | Consented request lifecycle; guarded send; protected callbacks; OTP disabled. |
| Complete looks options/CRUD/duplicate/media | `backend/app/complete_look_api.py:106-165` | B4 board built from owned existing records. |

- All `POST /analyze` and `POST /start` calls are treated as inference triggers in tests and browser blockers; the current audit did not call them.

### Providers and guards

- `VisionProvider` protocol and strict `GarmentAttributes` schema are in `backend/app/vision.py:19-77`.
- `ManualVisionProvider`, `LocalQwenVisionProvider`, `RemoteQwenVisionProvider`, and `LocalLlamaVisionProvider` are selected by `get_vision_provider()` (`vision.py:79-255`). Local file loading uses `local_files_only=True` and `trust_remote_code=False` (`vision.py:133-140`); remote use requires explicit destination consent (`backend/app/vision_api.py:56-59`).
- AppLink provider is fixed HTTPS, allowlisted recipient, one ASCII message, no redirect, no retry, and explicit `unknown` on ambiguous outcomes (`backend/app/applink.py:13-100`).
- Try-on is loopback/operator-gated, offline, original-garment-only, and under a shared GPU admission lock (`backend/app/tryon_api.py:31-66`, `:271-425`; `backend/app/local_gpu.py`).
- Beauty landmark detection is on-device MediaPipe with GPU-to-CPU fallback (`frontend/app/lib/faceLandmarker.ts:3-44`); backend only stores owned previews and metadata.
- Complete look explicitly performs no rendering or inference (`backend/app/complete_look_api.py:1`, `:93`).

## E. Feature status table

| Module / slice | State | Boundary and evidence |
|---|---|---|
| 1. SilaiID measurements and fitting identity | `implemented` | Owner-scoped versioned records, unit conversion, approval, feedback; `backend/app/main.py:123-166`, `:209-275`. |
| 1a. Fit avatar | `partial` | Saved approximate 2D proportions, not body reconstruction or fit prediction; `frontend/app/components/FitAvatar.tsx:5-32`; `docs/product/PRODUCT_SCOPE.md:57`. |
| 2. AI garment recognition | `implemented` | Real local Qwen/GPU paths, strict schema, correction/approval persistence; commercial license unresolved; `backend/app/vision.py:19-240`, `backend/app/vision_api.py:27-93`. |
| 3. Visual garment customization | `partial` | Real saved choices and SVG preview; no edited garment pixels; `docs/product/PRODUCT_SCOPE.md:15`, `docs/ai/B3_TRYON.md:16-18`. |
| 4. Real clothing virtual try-on | `experimental` | Real FASHN local inference and lifecycle exist; one weak sample, artifacts, non-commercial parser, customized mode blocked; `docs/ai/B3_TRYON.md:20-59`. |
| 5. Makeup preview | `implemented` | B1 on-device landmarks, lips/blush/eyeshadow, shade/intensity/reset/before-after, private saved looks; `frontend/app/components/BeautyStudio.tsx:52-268`. |
| 6. Korean-inspired seasonal color | `implemented` | B2 manual 12-subtype palettes, comparisons, draping, caveat and saved preference; no ethnicity/undertone claim; `frontend/app/components/PersonalColorStudio.tsx:32-267`. |
| 7. Foundation shade exploration | `planned` | No verified foundation product/shade data or lighting-calibrated comparison surface found; `docs/product/UX_SPECIFICATION.md` screen requirements, `docs/product/FEATURE_MATRIX.md`. |
| 8. Glasses/accessory previews | `partial` | B4 accessory colors/families are saved ideas only; no anchored glasses/ear/neck rendering found; `frontend/app/components/CompleteMyLook.tsx:10-16`, `:52`. |
| 9. Digital wardrobe | `planned` | No owned-item inventory, wardrobe API, or closet navigation found; `frontend/app/page.tsx:63`, `docs/product/PRODUCT_SCOPE.md:21`. |
| 10. Grounded LLM stylist | `planned` | Qwen extractor is explicitly not a stylist; no grounded recommendation surface found; `docs/product/PRODUCT_SCOPE.md:22`. |
| 11. Occasion-based outfit planning | `planned` | B4 has an occasion/notes field, not saved outfit plans or real item/catalogue constraints; `backend/app/complete_look_api.py:1-104`. |
| 12. Tailoring briefs/fitting feedback | `implemented` | Real versioned PDF and feedback; schematic not fit simulation; `backend/app/tailoring_pdf.py:35-94`, `backend/app/main.py:252-258`. |
| 13. Shop/product discovery | `planned` | No sourced catalogue, provenance, price freshness, or retailer links found; `docs/product/PRODUCT_SCOPE.md:25`. |
| 14. Real AppLink SMS/approved OTP | `blocked` | Guarded contract and mocks only; provisioning, credentials, egress IP, recipient, tariff, callback, and live approval absent; `docs/applink/APPLINK_INTEGRATION.md:7-27`. |
| 15. Next.js website | `implemented` | One real Next.js route with client-side views and API proxy; `frontend/app/page.tsx:1`, `frontend/next.config.ts:2`. |
| 15a. Expo Android/iOS application | `planned` | No Expo, React Native, Android, iOS, or native build source found; `frontend/package.json:15-32`. |
| B4 Complete My Look | `partial` | Existing-record styling board with snapshots/CRUD; not generated beauty/full-body output or real accessory assets; `backend/app/complete_look_api.py:1`, `frontend/app/components/CompleteMyLook.tsx:69`. |

## F. Release A baseline: identity, recognition, customization, and export

- Accounts, sessions, measurements, inspirations, designs, versions, PDFs, and feedback are old working capabilities preserved in `backend/app/main.py` and tested by `backend/tests/test_workflow.py:14-67`.
- PDF output is a readable versioned tailoring specification with a schematic and explicit disclaimer, not a fit guarantee (`backend/app/tailoring_pdf.py:1`, `:35-94`, `backend/app/tailoring_pdf.py:58`; `docs/archive/RELEASE_A_VERIFICATION.md:9`).
- Design source validation requires owned inspiration and reviewed attributes (`backend/app/main.py:203-207`). A design confirms exact measurement and construction snapshots; later edits do not overwrite history.
- Garment recognition uses a replaceable provider, strict JSON schema, polling, uncertainty, visible fields, and explicit approval before applying (`frontend/app/components/VisionAnalysis.tsx:24-71`; `backend/app/vision_api.py:27-93`).
- Real Qwen evidence is historical, not rerun in this audit. The local-server route used llama.cpp `b12719` commit `22b99122e` and `ggml-org/Qwen2.5-VL-3B-Instruct-GGUF` revision `5037fcf163dd95d1e41d1974465f0898ed108ca2` (`docs/ai/REAL_INFERENCE_REPORT.md:9-13`).
- Ten-image Qwen evaluation produced 10/10 valid outputs but limited exact matches: category 5/10, neckline 3/10, sleeve length 4/10, silhouette 5/10, grouped kurti/kameez 7/10 (`data/evaluation/REPORT.md:3-12`). Labels were assistant-created without independent adjudication (`data/evaluation/REPORT.md:14-21`).
- Qwen commercial use remains blocked by upstream license despite MIT runtime and Apache-2.0 GGUF metadata (`docs/ai/REAL_INFERENCE_REPORT.md:16`; `docs/ai/GARMENT_AI.md:28`).
- Unit-safe editing, construction text, separate finished dimensions, and saved approximate avatar are Release A additions described at `docs/product/IMPLEMENTATION_ROADMAP.md:75-81`.

## G. Website, B1 Beauty Studio, and B2 Personal Color

- The only Next.js route is `/`; views are React state, not URLs (`frontend/app/page.tsx:1`, `:30`, `:54`, `:63-65`). Layout metadata is at `frontend/app/layout.tsx:2-3`; API rewrite at `frontend/next.config.ts:2`.
- Actual nav labels are `My workspace`, `Design Studio`, `Beauty Studio`, `Personal Color`, `Complete My Look`, conditional `Virtual Try-On`, `My designs`, `My SilaiID`, and `Fit history` (`frontend/app/page.tsx:63`). Missing specified nav includes `My Closet`, `AI Stylist`, `Tailoring Requests`, `Settings`, `Help`, and `Shop & Discover`.
- Auth/draft state uses `sessionStorage` keys `silai-token`, `silai-name`, and `silai-draft:${key}` (`frontend/app/page.tsx:40-43`). Unsaved drafts are restored across remounts but are not server records.
- B1 Beauty Studio (`frontend/app/components/BeautyStudio.tsx:52-268`) loads a private face image, detects landmarks on-device, renders lipstick/blush/eyeshadow on Canvas 2D, supports reset/before-after, and persists only consented preview metadata plus private files through `backend/app/beauty_api.py:104-194`.
- MediaPipe local model loading with GPU fallback to CPU is at `frontend/app/lib/faceLandmarker.ts:3-44`; landmark regions and drawing are at `frontend/app/lib/makeup.ts:1-151`.
- B2 Personal Color Studio (`frontend/app/components/PersonalColorStudio.tsx:32-267`) uses 12 subtypes and palettes (`frontend/app/lib/personalColor.ts:12-123`), private selfie/on-device landmarks, comparison axes, digital draping, saved profile/favorites, and explicit handoffs to Beauty, Design Studio, and Complete My Look.
- B2 status is manual by design: `Manual comparisons only; no automated undertone or season classification.` (`backend/app/color_api.py:128-136`). Caveat text rejects ethnicity inference and darkness-based assignment (`frontend/app/lib/personalColor.ts:9-10`).
- Components tests are contract/mocked tests: `frontend/tests/beauty-studio.test.tsx:25-96`, `frontend/tests/personal-color-studio.test.tsx:25-97`, `frontend/tests/measurement-units.test.tsx:4-16`, `frontend/tests/fit-avatar.test.tsx:6-20`.

## H. B3 real virtual try-on

- B3 is loopback research, not a public feature. The backend gate defaults false; generation requires `TRYON_RESEARCH_ENABLED=true`, loopback request origin, offline isolated worker, verified permission record, exact pair hashes, and explicit approval (`docs/ai/B3_TRYON.md:7-14`; `backend/app/tryon_api.py:53-66`, `:233-312`, `:342-359`).
- Only `mode=original` is supported. Saved design neckline/color/silhouette controls are schematic choices and do not create a garment photograph; customized mode is visibly disabled and rejected (`docs/ai/B3_TRYON.md:16-18`; `backend/app/tryon_api.py:31-35`, `:274-279`).
- Real final browser run used permissioned Commons person 09 and garment 03, with hashes/attribution in `data/evaluation/sources.json`. Person 09 is cropped and not a full-body quality benchmark; garment 03 has a cluttered patterned background (`docs/ai/B3_TRYON.md:20-22`).
- Actual evidence: FASHN VTON v1.5 model revision `7720683168567eb5a2a4c67f15116c6e29c83ded`, source revision `7c0f10af3f91ad4048fe9729c470a13ef905d25a`, RTX 5050 Laptop CUDA bf16, load 11.078 s, inference 46.609 s, worker total 70.938 s, peak Torch allocated 2,919,913,472 bytes and reserved 3,688,890,368 bytes, 20 steps, seed 42, 485×864 PNG, SHA-256 `23e9aee80a5c8b2712f0d21db28e80af431d86276d0155cfcfcfac46729b17fc` (`docs/ai/B3_TRYON.md:24-35`; `tmp/b3-playwright/evidence.json`).
- Visual limitations remain: the star pattern transferred, but sleeves/coverage differed and the patterned surroundings contaminated the garment. One successful pair is not an accuracy evaluation, fit, cutting, measurement, fabric, or identity guarantee (`docs/ai/B3_TRYON.md:41-43`).
- An earlier real CUDA run returned an entirely black PNG. The intermittent cause was not established; the worker now rejects non-finite diffusion values and uniform/blank output, and the controller independently rejects blank images. There is no automatic retry or fabricated image (`docs/ai/B3_TRYON.md:45`; `experiments/tryon/worker.py:77-89`; `experiments/tryon/test_lifecycle.py:15-20`).
- Lifecycle tests cover path containment, permissions/hashes, queued cancel/delete, worker failure never publishing a preview, missing result not being success, and late output cleanup (`experiments/tryon/test_lifecycle.py:15-75`).
- Licensing blocks commercial/public launch: FASHN VTON, DWPose, and YOLOX are Apache-2.0, but FASHN human parser inherits NVIDIA SegFormer non-commercial research/evaluation restrictions (`docs/ai/B3_TRYON.md:57-59`; `backend/app/tryon_api.py:36-39`).
- Historical browser artifacts referenced by docs/tests, not visually inspected in this audit: `tmp/b3-playwright/desktop-inputs.png`, `desktop-progress.png`, `downloaded-result.png`, `desktop-result.png`, `mobile-result.png`, and `evidence.json`.

## I. B4 Complete My Look

- Verdict: `partial`. B4 is an existing-record styling board, not a generated full-body beauty try-on and not a new inference pipeline (`backend/app/complete_look_api.py:1`, `:93`; `frontend/app/components/CompleteMyLook.tsx:69`).
- A board holds a selected saved design/version, selected palette snapshot, saved makeup look, compatible original-garment genuine try-on, accessory colors/families, occasion, and notes (`frontend/app/components/CompleteMyLook.tsx:54-67`; `backend/app/complete_look_api.py:51-56`, `:84-104`).
- Accessory suggestions are deterministic color ideas from palette/outfit colors, with an explicit no-products note (`frontend/app/components/CompleteMyLook.tsx:10-16`, `:52`, `:63`). There is no product availability, real retail item, or anchored accessory renderer.
- Backend validates owner, exact design/source, genuine verified try-on, output hash, and retained-but-unavailable deleted refs (`backend/app/complete_look_api.py:41-74`, `:89-103`). Board delete preserves source media (`complete_look_api.py:152-159`).
- Backend tests explicitly state they are board-contract tests with existing-record fixtures, not AI/beauty inference evidence (`backend/tests/test_complete_look.py:1`). They cover CRUD snapshots, no private file copy, owner/invalid/deleted refs, and exact try-on garment/hash validation (`test_complete_look.py:41-99`).
- Frontend test doubles explicitly avoid generated media or AI success claims (`frontend/tests/complete-look.test.tsx:1`); tests cover save/reopen/edit/delete, handoffs, and accessory colors (`complete-look.test.tsx:22-65`).
- Historical browser evidence: `frontend/e2e/complete-look.spec.ts:7` gates on `RUN_B4_TESTS='1'`; the test aborts `POST` calls ending in `/analyze` or `/start` and non-loopback external requests (`complete-look.spec.ts:13-18`).
- `tmp/b4-qa/evidence.json` records eight checks: real existing records, actual browser makeup landmarks/renderer, reused verified try-on with no new inference, CRUD and duplicate, palette and accessories, four source handoffs, mobile sheet/no overflow, and linked preview deletion. It records empty `runtime_errors`, `external_requests`, and `inference_requests`; the complete-look ID is present but not reproduced here.
- `backend/scripts/prepare_b4_qa.py:1-4` creates a new isolated QA account; it requires the B3 verified result flag/hash and permissioned Commons samples, refuses pending jobs, and does not perform GPU inference or external HTTP. It writes a local session file containing a bearer token; token value is intentionally omitted.
- Historical artifacts, not visually inspected in this audit: `tmp/b4-qa/desktop-look.png`, `mobile-look.png`, `mobile-controls.png`, `evidence.json`, and `session.json`.
- B4 is not fully complete because accessory previews/assets are absent, no generated full-body composite exists, no B4 report exists in `docs/`, and `docs/product/IMPLEMENTATION_ROADMAP.md:74` still says B4 was not started.

## J. Tailoring requests and AppLink

- The older simulated notification path remains explicitly labeled simulation only (`frontend/app/page.tsx:77`; `docs/product/FULL_PRODUCT_ROADMAP.md:19`).
- New AppLink contract code creates consented, idempotent tailoring requests with minimized SMS text that excludes name, measurements, image, notes, PDF URL, and bearer links (`backend/app/tailoring_api.py:102-138`).
- Sending requires exact approved recipient/preview, consent version, and a one-time atomic claim; gateway `S1000` is acceptance, not delivery (`backend/app/tailoring_api.py:161-190`; `backend/app/applink.py:62-100`).
- Callbacks require protected ingress with token/IP checks; inbound `ACCEPT`/`DECLINE` must correlate recipient phone and provider message ID (`backend/app/tailoring_api.py:81-93`, `:212-243`).
- Phone verification always rejects because successful verification can activate a subscription; OTP and subscription routes remain disabled (`backend/app/tailoring_api.py:245-256`; `frontend/app/components/TailoringRequests.tsx:42-45`).
- UI keeps send disabled when `status.can_send=false`, distinguishes `accepted` from delivery/tailor response, and warns on `unknown` (`frontend/app/components/TailoringRequests.tsx:19-36`).
- Provisioning is absent: no application ID, API password, recipient approval list, approved egress IP, sender, tariff/charged-party confirmation, callback ingress, live transaction, or handset receipt is verified (`docs/applink/APPLINK_INTEGRATION.md:7-27`).
- `docs/applink/APPLINK_SETUP.md:5-13` explains that AppLink “Allowed Host Address(es)” means the backend’s public outbound IP, not a purchased domain; no public-IP lookup or provisioning was performed.
- AppQuest dates in local docs: final proposal deadline `30 November 2026 at 11:59 PM BST`, finalists live by `16 December 2026`; no deployed URL is required, but a working live API is expected (`docs/applink/APPLINK_INTEGRATION.md`).

## K. Verification evidence

### Current audit checks

These were run in this audit without live GPU, SMS, OTP, downloads, or external private-image transfers.

| Check | Command | Result |
|---|---|---|
| Backend tests | `& ".\backend\.venv\Scripts\python.exe" -m pytest -q` from repository root | `49 passed, 1 warning in 17.29s`, exit `0`. Warning is Starlette/httpx test-client deprecation. |
| Try-on lifecycle | `& ".\backend\.venv\Scripts\python.exe" -m pytest -q experiments/tryon/test_lifecycle.py` | `6 passed in 4.86s`, exit `0`. Contract only; no model quality evidence. |
| Frontend tests | `npm test` in `frontend` | `Test Files 7 passed | 1 skipped (8)`, `Tests 19 passed | 1 skipped (20)`, exit `0`. |
| Typecheck | `npm run typecheck` in `frontend` | exit `0`. |
| Production build | `npm run build` in `frontend` | exit `0`; Next.js `16.4.6` Turbopack; `3/3` static pages; route `/`. |

- Skipped in current audit: `frontend/tests/real-workflow.test.tsx:15` requires `RUN_REAL_VISION_TESTS='1'`; `frontend/e2e/tryon.spec.ts:10` requires `RUN_REAL_TRYON_TESTS='1'`; `frontend/e2e/complete-look.spec.ts:7` requires `RUN_B4_TESTS='1'`.
- No screenshot was visually inspected during this audit. Screenshot paths are historical artifacts only.
- No live FASHN worker, Qwen model server, AppLink SMS endpoint, OTP endpoint, physical handset, public deployment, paid GPU, or download was exercised.

### Historical evidence snapshots

These are milestone reports, not additive current counts.

| Snapshot | Result | Boundary |
|---|---|---|
| Qwen milestone | Backend 12 passed; TypeScript and production build passed; opt-in live React/HTTP/Qwen/PDF workflow 1 passed (`docs/ai/REAL_INFERENCE_REPORT.md:52-57`) | jsdom/HTTP, not native browser visual acceptance (`REAL_INFERENCE_REPORT.md:36`). |
| AppLink milestone | 27 backend; 3 mocked SMS UI tests; combined Vitest 4 passed including one opt-in real workflow; later re-verified with TS/build and DNS/TLS (`docs/applink/APPLINK_INTEGRATION.md:130-137`) | Mock/reachability, not live API transaction. |
| B3 milestone | Backend plus lifecycle 52 passed (46 backend, 6 lifecycle); frontend 17 passed; TypeScript/build passed; Playwright real local FASHN flow passed (`docs/ai/B3_TRYON.md:65-69`) | One sample; API/component doubles are not inference evidence (`B3_TRYON.md:65`). |
| Release A | Backend 29; lifecycle 5; frontend 7; TypeScript/build/PDF passed; native browser/device unavailable; SMS/OTP/push none (`docs/archive/RELEASE_A_VERIFICATION.md:18-27`) | Historical checkpoint. |
| B4 historical browser QA | `tmp/b4-qa/evidence.json` checks passed; `tmp/b3-playwright/test-results/.last-run.json:2-3` says `status: passed`, `failedTests: []` | Shared Playwright output directory is not milestone-labeled. |

## L. Blockers, unanswered questions, and next actions

### Top ten blockers

1. Qwen commercial license is unresolved; upstream Qwen Research License restricts commercial use despite MIT runtime and Apache-2.0 GGUF metadata. Permission or a replacement model is required.
2. FASHN complete stack is not commercially cleared because the human parser inherits NVIDIA SegFormer non-commercial research/evaluation terms.
3. AppLink has no live transaction: provisioning, credentials, public egress allowlisting, consenting test recipient, sender, tariff/charged-party confirmation, callback ingress, and explicit cost/message approval are missing.
4. Try-on visual quality is not production evidence: one cropped person image, one cluttered garment image, altered sleeves/coverage, background contamination, and intermittent prior black output with unknown cause.
5. Customized-design try-on is blocked because saved design choices/SVG do not produce edited garment pixels; a real garment-pixel editing pipeline and acceptance evidence are needed.
6. B4 accessory handling is colors/families only; anchored glasses/ear/neck accessories, real assets, and generated full-body composite output are absent.
7. Expo Android/iOS application is absent; responsive Next.js is not a native app and has no handset evidence.
8. Digital wardrobe, grounded LLM stylist, occasion planning, foundation shade exploration, and shop/discovery remain unimplemented against the 15-module scope.
9. Production hardening remains: relational migration rehearsal, rate limits, stronger session/cookie controls, retention/export/deletion, private object storage, durable workers/observability, accessibility evidence, and deployment approval.
10. Documentation and acceptance evidence are inconsistent: no B4 report, stale roadmap/matrix language, no native visual inspection in this audit, and historical reports are not additive current test counts.

### Unanswered questions requiring user input

- Should Qwen be commercially licensed, replaced, or kept as local research-only?
- Should FASHN try-on remain non-commercial research until a commercially cleared replacement is chosen?
- Which AppLink application ID provisioning, public egress IP, whitelisted test number, sender, tariff/charged party, and callback method will be used, and who approves one live message and cost?
- Should customized-design try-on proceed by building a real garment-pixel editing pipeline, or should product copy permanently disclose original-image-only input?
- Should B4 become a real accessory/full-look renderer, or remain an existing-record styling board with color suggestions?
- What Android/iOS devices and Expo release timeline are required for requirement 15?
- Which verified product/catalogue sources, freshness rules, and outbound link policy should drive shop/discovery and foundation shade claims?
- Should relational migrations and backup/rollback rehearsal be authorized before any production deployment?
- Which diverse, clean, full-body permissioned pairs are approved for try-on evaluation, and who adjudicates labels independently?
- Should stale docs (`FEATURE_MATRIX.md`, `IMPLEMENTATION_ROADMAP.md`) be corrected in a separate documentation change after this audit?

### Recommended next actions

1. Resolve the two model licensing decisions before any commercial/public deployment.
2. Complete AppLink provisioning and run exactly one owner-approved live transaction with separate acceptance, handset receipt, and tailor-response evidence.
3. Keep Qwen corrections and try-on output visibly user-correctable and non-guaranteed until better evaluation exists.
4. Decide B4 scope: board-only versus real accessory/full-look rendering; do not imply generated imagery from saved records.
5. Build or explicitly defer the missing wardrobe/stylist/discovery/occasion slices as independently reviewable vertical slices.
6. Create Expo and run real Android/iOS acceptance only after the web model/data contracts settle.
7. Rehearse migrations/backups and production hardening before exposing any service publicly.
8. Update stale docs after the audit, preserving historical reports as history rather than rewriting them as current claims.

## M. Post-audit documentation update — 26 November 2026

- The stale B4/B3 status language identified in sections B, E and L was corrected in `FEATURE_MATRIX.md`, `IMPLEMENTATION_ROADMAP.md` and `PRODUCT_SCOPE.md`. This addendum, not the historical sections above, is the current documentation-status note.
- `B4_COMPLETE_MY_LOOK.md` was created with verified workflow, API contracts, privacy behavior, final commands, screenshot paths and explicit visual-inspection limits.
- `PROJECT_HANDBOOK_SOURCE.md` was created as a source-grounded 27-section handbook input using the exact status vocabulary requested by the owner.
- `APPQUEST_READINESS.md` was created with the recorded AppQuest requirements, current mocked-versus-live boundary, verified local evidence and remaining external blockers.
- Final verification after documentation work: backend plus lifecycle `55 passed, 1 warning`; frontend `19 passed | 1 skipped`; TypeScript and production build passed; opt-in B4 Playwright `1 passed`. No SMS, OTP, paid API, public deployment, new GPU inference or commit/push was performed.
