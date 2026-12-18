# silaiD full product roadmap and repository audit

Audit date: 25 November 2026. Scope authorized for this milestone: audit and real garment-analysis integration. silaiD is the wider personal fashion, beauty, wardrobe, styling and tailoring product; SilaiID is its reusable measurement/fitting identity. The existing tailoring flow is retained.

## Baseline before changes

The original four API integration tests passed before implementation. Next.js TypeScript checking also passed during the preceding launch verification. There were no Git commits; all MVP source files were untracked. No existing SQLite records or uploads have been removed or migrated.

| Area | Baseline behavior | Source / evidence |
|---|---|---|
| Accounts | Real registration, scrypt password hashes, hashed opaque sessions, expiration, server logout revocation | `backend/app/main.py`, auth tests |
| Measurements | Real owner-scoped, versioned database records; inches converted to cm; approval required | `/profiles`, workflow tests |
| Inspiration upload | Real private JPEG/PNG/WebP storage; normalized orientation; stripped metadata; size/pixel validation | `/inspirations`, upload tests |
| Garment AI | Absent at baseline; upload text explicitly described manual editing | No model packages or inference code existed |
| Studio | Real manual form editing and database saves | `frontend/app/page.tsx`, design APIs |
| Preview | Hand-authored SVG geometry and repeating patterns; illustrative, not generative AI or fit simulation | `Garment` component |
| Tailoring cards | Real ReportLab PDF from immutable confirmed design/measurement snapshots | `brief.pdf`, workflow tests |
| Saved designs / fit feedback | Real owner-scoped persistence and reloading | `/designs`, `/feedback` |
| SMS | Explicit simulation only; consent and idempotency logs, no Applink network calls | `/share`, `/notifications` |
| Static content | Sage hero garment, eight palette swatches, copy, labels and SVG patterns | Frontend source; never image-derived predictions |
| Face/color/beauty/closet/stylist/try-on/shop | Not implemented; no hidden models, catalogues, weather APIs or retailer feeds | Entire source inventory |

The local demo account contains synthetic measurements and a synthetic garment image; those are demo records, not AI results. No real AI inference ran in the baseline.

## Repository inventory

- `frontend/app/page.tsx`: the sole application route `/`, using React state to switch workspace, saved designs, studio, SilaiID and fit-history views. Components: `App`, `Garment`, `Choice`, `DesignCard`. There are no separate URL routes for these views yet.
- `frontend/app/layout.tsx`: root document and metadata.
- `frontend/app/globals.css`: existing cream/sage editorial design, DM Sans/Manrope with fallbacks, Georgia italics, sidebar, panels, forms, responsive breakpoints at 1450/1180/900/680px, reduced-motion handling.
- `frontend/next.config.ts`: local `/api/:path*` fallback proxy to `API_URL`, default `http://127.0.0.1:8000`; production browsers call `NEXT_PUBLIC_API_URL` directly.
- `frontend/package.json`, lockfile, TypeScript configuration: Next.js 16.4.6, React 19, lucide icons, TypeScript. Scripts: dev, build, start, typecheck. No existing frontend test runner.
- `backend/app/main.py`: original entire backend (auth, records, measurements, uploads, design snapshots, PDFs, feedback, simulated sharing).
- `backend/tests/test_workflow.py`: original four integration tests. Test DB/uploads are temporary, separate from user data.
- `backend/requirements.txt`: FastAPI, Uvicorn, SQLModel/SQLAlchemy, psycopg, multipart, Pillow, ReportLab, httpx, pytest.
- `data/taxonomy.json`, `annotations.csv`, `permissions.csv`: static labeling templates only; no trained dataset.
- `compose.yaml`: optional local PostgreSQL 17 service; not needed for SQLite execution.
- `.env.example`: examples only, not auto-loaded. `.gitignore`: local DB, model weights, uploads, caches, build outputs and environments excluded.
- `README.md`: installation, running, core flow and existing production limitations. `pytest.ini`: test discovery/import configuration.

Original APIs under `/api/v1`: auth register/login, session logout, health, GET/POST profiles, POST inspirations, GET private inspiration image, GET/POST designs, PATCH design, POST confirm, GET versioned brief.pdf, POST/GET feedback, POST share, GET notifications. All existing routes remain.

## Existing database and preservation strategy

SQLModel creates one `record` table with primary key `id`, indexed `owner` and `kind`, and a JSON string `payload`. Original kinds: user, session, measurement, inspiration, design, feedback, notification. Sessions have SHA-256 token IDs; other records use random IDs. Measurement versions and confirmed design snapshots live inside JSON payloads. Private files are referenced by random keys, not blobs in SQL.

Default: `backend/silaiid.db` (SQLite). Optional `DATABASE_URL` selects PostgreSQL. There are **no pre-existing Alembic migrations or dedicated relational domain tables**. This milestone adds `ai_job` and `analysis_review` kinds using the existing indexed envelope, with no schema alteration or destructive migration. Reviewed output is immutable and referenced by `analysis_review_id` on a design. Existing design JSON without this field remains readable. Failed/restarted jobs are retained for retry/audit.

New tests reopen a separate SQL session to verify stored jobs/reviews and their owner. Existing tests verify historical designs remain unchanged after measurement edits. Optional PostgreSQL is not claimed as tested here; a real migration rehearsal and relational migration suite belong to milestone 5. Do not copy a SQLite file into PostgreSQL or switch a user's backend silently. See `POSTGRESQL_MIGRATION.md` for the explicit rehearsal boundary.

## Available development hardware

Observed using Windows CIM and `nvidia-smi`:

- Windows, Python 3.12, Node.js/npm available.
- AMD Ryzen 7 250 with Radeon 780M, 8 CPU cores.
- 16,435,761,152 bytes physical RAM (about 15.3 GiB).
- NVIDIA GeForce RTX 5050 Laptop GPU, **8151 MiB VRAM**, initially 7910 MiB free, driver 595.95. Windows CIM reported a truncated 4GB value; `nvidia-smi` is the VRAM source used for planning.
- Integrated Radeon 780M is not the selected CUDA device.
- About 95.6 GB free on D: before optional AI downloads.
- torch, transformers, accelerate and qwen-vl-utils absent at baseline. Existing web/backend dependencies already installed.

The completed local experiment uses Qwen2.5-VL-3B Q4_K_M GGUF with its matching Q8_0 vision projector, llama.cpp b12719 and Vulkan1 (RTX 5050). PyTorch downloads remained incomplete and are not required by this route. Actual GPU inference, a ten-image evaluation and a live React/API/PDF workflow are recorded in `REAL_INFERENCE_REPORT.md`; prediction accuracy and native browser visual acceptance remain limited.

## Milestones

| Milestone | Deliverables | Verification boundary |
|---|---|---|
| 1 — garment understanding | Replaceable VisionProvider; actual local Qwen generate path; explicitly configured remote GPU adapter; honest manual fallback; persisted jobs; editable review UI; approval before applying; API/privacy/schema tests | See `GARMENT_AI.md` for actual model execution and limitations. No canned predictions in product code. |
| 2 — Personal Color Studio | MediaPipe Face Landmarker, neutral-light guidance and image-condition checks, facial regions, OpenCV/CIELAB exploration, interactive photo draping, 4-season candidates, optional 12-season grouping, private user-corrected preference | Test face/lighting failures across skin tones. No darkness-based season assignment, no definitive undertone claims. |
| 3 — Beauty & Accessories | Landmark-based lipstick/glasses photo overlays, before/after, shade controls/reset, private saved preferences, blush/accessory color families | Foundation comparisons remain distinct from overlays; verified catalogue required for product shade claims. |
| 4 — Closet and stylist | Private photo wardrobe CRUD, categories/colors/patterns/occasions/favorites, real saved outfit combinations, reusable vision suggestions, structured filters/compatibility rules and replaceable LLM explanations | Every suggested owned item must reference actual wardrobe IDs. Test budget/coverage/occasion constraints and no invented items. |
| 5 — try-on and deployment | Research FASHN VTON 1.5 and all component licenses; replaceable TryOnProvider, private person/garment inputs, async jobs, generated preview deletion, production migrations/deployment; optional verified catalogue integration | No fake output or fit-accuracy claim. GPU/model evidence and approval before paid inference. Retail offers require actual sources. |

Future navigation: My workspace, Design Studio, My SilaiID, Personal Color Studio, Beauty & Accessories, My Closet, AI Stylist, Virtual Try-On, Shop & Discover, Fit History. This milestone exposes the real Design Studio entry and retains My designs. It does not add decorative nonfunctional links for later studios.

Future entities: ColorProfile, ColorAnalysisSession, WardrobeItem, Outfit/OutfitItem, BeautyPreference/BeautyPreview, TryOnSession, ProductCatalogItem, and dedicated AiInferenceJob tables when the relational schema is introduced. Every photo/record needs ownership checks, explicit third-party consent when relevant, status tracking, bounded processing, and defined deletion semantics. Do not infer missing body dimensions or make scientifically definitive color claims.

## Research sources

- [Official Qwen2.5-VL-3B model card](https://huggingface.co/Qwen/Qwen2.5-VL-3B-Instruct): model-specific multimodal generation and resolution controls.
- [Official checkpoint license](https://huggingface.co/Qwen/Qwen2.5-VL-3B-Instruct/raw/main/LICENSE): Qwen Research License; non-commercial use, separate commercial permission required. Do not assume this particular 3B checkpoint is Apache licensed.
- [Transformers Qwen2.5-VL documentation](https://huggingface.co/docs/transformers/model_doc/qwen2_5_vl): processor/generation integration.
- [PyTorch local installation](https://pytorch.org/get-started/locally/): select a compatible CUDA Windows build.
- [bitsandbytes installation](https://huggingface.co/docs/bitsandbytes/main/en/installation) and [Transformers quantization](https://huggingface.co/docs/transformers/v4.57.1/en/quantization/bitsandbytes): NF4 options and platform support. GPU feasibility is an engineering inference, not a guaranteed benchmark.

MediaPipe and FASHN implementation/licensing are scheduled for their actual milestones; they are not claimed as investigated, installed or working in milestone 1.
