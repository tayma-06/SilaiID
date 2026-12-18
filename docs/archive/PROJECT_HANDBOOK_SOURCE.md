# Project handbook source — silaiD / SilaiID

Source-grounded handbook input for the development handbook. Audit date: 26 November 2026. Repository: `D:\GitHubProjects\SilaiID`. This document uses exact repository evidence, exact file paths and exact API routes; it does not invent a DressUP source tree, private media, secrets, model binaries, live provider results, or native mobile evidence.

Status labels are deliberately restricted to:

- `IMPLEMENTED AND TESTED` — real persisted behavior with relevant automated acceptance evidence in the stated boundary.
- `IMPLEMENTED BUT VISUALLY UNVERIFIED` — real behavior exists, but no human visual/native-device acceptance is claimed.
- `EXPERIMENTAL / LOCAL RESEARCH ONLY` — genuine inference exists, but quality, licensing, reproducibility or productization gates remain.
- `PARTIALLY IMPLEMENTED` — a usable web subset exists while full journey/platform/asset requirements remain.
- `PLANNED` — requirement is in scope but no working implementation of its journey was found.
- `BLOCKED BY EXTERNAL APPROVAL` — source exists but an external license, provisioning, permission, credential or approval condition prevents required live behavior.

No commit or push was made. The working tree contains preserved tracked modifications and untracked B1/B2/B3/B4 source backed up under `tmp/b4-preservation/tracked.patch` and `tmp/b4-preservation/untracked.zip`.

## 1. Original DressUP / silaiD ideation and product promise — PARTIALLY IMPLEMENTED

The source concept is a Bangladesh-first fashion/tailoring workspace: upload inspiration, recognize visible details, customize, apply SilaiID measurements, visualize, explore color/beauty, save a look and send approved tailoring instructions. Product promise: **See it. Style it. Make it yours.** No separate `DressUP` application tree was found; the current source of record is `docs/product/FULL_PRODUCT_ROADMAP.md`, `docs/product/PRODUCT_BLUEPRINT.md`, `docs/product/UX_SPECIFICATION.md` and `docs/product/PRODUCT_SCOPE.md`. The tailoring MVP, recognition and several studios exist; the full connected product does not.

## 2. Locked scope, authority and release sequence — PARTIALLY IMPLEMENTED

`docs/product/PRODUCT_SCOPE.md:3` is the authoritative boundary. Fifteen modules remain required. Release A established measurements, recognition, editor, avatar and PDFs; Release B has loopback try-on, B1/B2 studios and B4 boards, but no Android/Expo; Release C remains planned. Statuses may change with evidence, not by documentation language.

## 3. Repository snapshot and preservation — IMPLEMENTED AND TESTED

Branch is `main`; `origin` is `https://github.com/tayma-06/SilaiID.git` and local `main` is ahead by one commit. Latest local commit is `3f55b5b`. Verification did not reset, clean, commit or push. `AGENTS.md` is absent. Preserved artifacts include the original Next/FastAPI source, SQLite/uploads, model runtime configuration, PDFs, and ignored QA evidence under `tmp/`.

## 4. Runtime architecture and local runbook — IMPLEMENTED AND TESTED

Next.js `16.4.6` serves one route `/` at `http://127.0.0.1:3000`; FastAPI serves `/api/v1` at `http://127.0.0.1:8000`; `frontend/next.config.ts` proxies `/api/:path*`. `README.md`, `docs/ai/B3_TRYON.md` and `docs/ai/B4_COMPLETE_MY_LOOK.md` give loopback commands. Optional PostgreSQL is in `compose.yaml`; local SQLite is the zero-configuration default. No public deployment is claimed.

## 5. Persistence, migrations and media roots — PARTIALLY IMPLEMENTED

The main store is `record(id,owner,kind,payload)` in `backend/app/main.py`, with ownership enforced by owner/kind helpers. Current kinds include `user`, `session`, `measurement`, `inspiration`, `avatar`, `design`, `feedback`, `notification`, `ai_job`, `analysis_review`, `tailoring_request`, `beauty_photo`, `beauty_look`, `tryon_photo`, `tryon_job` and `complete_look`. `ColorPreference` is an additive table via `backend/app/migrations.py`. Private roots include uploads, beauty previews, try-on person/permission/job directories. Relational migrations, backup/rollback rehearsal and object storage remain production work.

## 6. Authentication, sessions and account isolation — IMPLEMENTED AND TESTED

`POST /api/v1/auth/{register,login}`, `POST /api/v1/session/logout` and `GET /api/v1/health` are implemented in `backend/app/main.py`. Passwords use scrypt; sessions are opaque hashed bearer tokens with seven-day expiry. Owner checks are applied to domain records and private media. Registering separate accounts is the documented isolation check.

## 7. SilaiID measurements, units and approval — IMPLEMENTED AND TESTED

`GET|POST /api/v1/profiles` stores cm values, converts inch input without changing physical values, and requires approval before profiles are used in confirmed designs. Measurement views and unit behavior are covered by existing frontend/backend tests. Photo-derived body measurement is explicitly not implemented.

## 8. Fit avatar and approximate 2D visualization — PARTIALLY IMPLEMENTED

`GET|POST /api/v1/avatars` stores owner-scoped height, base, view, measurement snapshot and limitations in `record(kind=avatar)`. UI is in the My SilaiID panel, not a dedicated 3D screen. Proportions are estimated; there is no cloth simulation, fit prediction or validated body reconstruction.

## 9. Private inspiration upload and media handling — IMPLEMENTED AND TESTED

`POST /api/v1/inspirations` and `GET /api/v1/inspirations/{id}/image` validate JPEG/PNG/WebP, normalize EXIF orientation, strip metadata, enforce size/pixel limits and enforce ownership. Files are referenced by random keys, not embedded in JSON. Deletion semantics are feature-specific and not a complete production retention system.

## 10. AI garment recognition — PARTIALLY IMPLEMENTED

`backend/app/vision.py` defines the provider protocol and strict `GarmentAttributes`; `backend/app/vision_api.py` exposes `GET /vision/status`, `POST /inspirations/{id}/analyze`, `GET /vision/jobs/{id}`, latest analysis and approval routes. Real local Qwen2.5-VL-3B GGUF Q4_K_M with Q8 projector via llama.cpp b12719/Vulkan1 is recorded in `docs/ai/REAL_INFERENCE_REPORT.md`. Ten-image exact-match accuracy is limited and labels were not independently adjudicated.

## 11. Garment review and user correction — IMPLEMENTED AND TESTED

The React review surface distinguishes recognized, uncertain, unknown, not-visible and manually corrected fields; approval is explicit before attributes are applied. `analysis_review` snapshots preserve provenance. Schema failures are not presented as model uncertainty. Real inference and mocked provider tests are documented separately.

## 12. Visual design studio and versioned designs — PARTIALLY IMPLEMENTED

`GET|POST /api/v1/designs`, `PATCH /api/v1/designs/{id}` and `POST /api/v1/designs/{id}/confirm` persist owner-scoped drafts and immutable confirmed versions with measurement/construction snapshots. The SVG preview reflects supported attributes; it is not an edited garment photograph. B3 explicitly rejects customized-design try-on because those pixels do not exist.

## 13. Tailoring specification and PDF — IMPLEMENTED AND TESTED

`GET /api/v1/designs/{id}/brief.pdf?version=` renders a versioned two-page ReportLab specification from confirmed records. Body measurements and preferred finished garment dimensions are separate; unsupported construction text remains visible. `docs/archive/RELEASE_A_VERIFICATION.md` records historical verification. Bangla shaping/full Unicode and production font pipeline remain unverified.

## 14. Fit feedback and history — IMPLEMENTED AND TESTED

`POST /api/v1/designs/{id}/feedback` and `GET /api/v1/feedback` persist structured fit feedback linked to the design and its versions. Fit History is a live website view. Feedback does not mutate approved measurements or historical PDFs.

## 15. B1 Beauty Studio — IMPLEMENTED BUT VISUALLY UNVERIFIED

`frontend/app/components/BeautyStudio.tsx` uses on-device MediaPipe landmarks and Canvas rendering for independently adjustable lips, blush and eyeshadow, with reset/before-after and no-face guidance. `backend/app/beauty_api.py` exposes `/beauty/status`, private `/beauty/photos`, image/delete routes, `/beauty/looks` and private preview/delete. B4 browser QA exercised a real B1 landmark/renderer path, but no human visual inspection is claimed.

## 16. B2 Personal Color Studio — IMPLEMENTED BUT VISUALLY UNVERIFIED

`frontend/app/components/PersonalColorStudio.tsx` and `frontend/app/lib/personalColor.ts` implement 12 manual subtypes, palettes, comparison, face-aware digital draping, lighting guidance and explicit handoffs. `/color/status`, `GET|PUT|DELETE /color/profile` and `/color/favorites` persist user-selected preferences; `backend/app/color_api.py` states that classification is manual only. No ethnicity inference or definitive undertone claim is implemented.

## 17. B3 real virtual try-on — EXPERIMENTAL / LOCAL RESEARCH ONLY

`backend/app/tryon_api.py`, `backend/app/local_gpu.py` and `experiments/tryon/` implement an owner-scoped, hash-bound, loopback-gated local FASHN VTON v1.5 workflow with consent, progress, compare, save, download, cancel and delete. One real CUDA run is recorded in `docs/ai/B3_TRYON.md` with measured timing/memory and visible artifacts. The FASHN human parser inherits non-commercial research/evaluation terms, customized garment pixels are unavailable, and one pair is not a quality evaluation.

## 18. B4 Complete My Look — PARTIALLY IMPLEMENTED

`backend/app/complete_look_api.py` and `frontend/app/components/CompleteMyLook.tsx` implement private owner-scoped styling boards over saved design snapshots, B1 looks, B2 palettes, genuine B3 results and accessory color/family ideas. APIs are `/complete-looks/options`, CRUD, duplicate and private media roles. Automated browser acceptance passed with no new inference; evidence is in `docs/ai/B4_COMPLETE_MY_LOOK.md` and `tmp/b4-qa/`. No anchored accessory renderer or generated full-body beauty composite exists.

## 19. Foundation shade exploration — PLANNED

No calibrated workflow, verified shade catalogue, product-specific evaluation or saved foundation preference surface was found. UX requirement is Screen 15 and product scope module 7. Any future implementation must avoid exact-match, medical or calibration claims.

## 20. Glasses and accessory previews — PLANNED

B4 saves accessory color and family ideas only. No anchored glasses/ear/neck overlays, licensed assets, scaling/occlusion controls, or dimensional fit evidence exist. Product scope module 8 and UX Screens 13/15 remain open.

## 21. Digital wardrobe and manual outfits — PLANNED

No wardrobe item API, owned-item inventory, closet navigation, outfit table, filters/favorites, or item deletion lifecycle was found. Saved tailoring designs and B4 boards are not wardrobe inventory. Product scope module 9 and UX Screens 17/18 remain open.

## 22. Grounded LLM stylist — PLANNED

No stylist session, recommendation API, grounded retrieval over owned items or evaluated LLM output exists. The Qwen garment extractor is not a stylist. Future recommendations must cite real owned/catalogue IDs, respect constraints and disclose uncertainty.

## 23. Occasion-based outfit planning — PLANNED

B4 stores a free-text `occasion` field, not an Occasion/OutfitPlan model with real item constraints, date/time behavior or saved plans. Product scope module 11 remains open.

## 24. Shop and product discovery — PLANNED

No sourced catalogue, retailer feed, provenance, price/stock freshness, affiliate disclosure or outbound product detail surface was found. Checkout/payment is a separate decision. Product scope module 13 and UX secondary navigation remain open.

## 25. AppLink SMS and approved OTP — BLOCKED BY EXTERNAL APPROVAL

`backend/app/applink.py` and `backend/app/tailoring_api.py` implement consented request creation, exact preview approval, guarded single-send claims, provider result validation, protected callbacks, optional inbound replies and disabled OTP. `docs/applink/APPLINK_INTEGRATION.md` records that no application provisioning, credentials, egress IP allowlisting, sender, recipient approval, tariff/charged-party confirmation, callback ingress, live transaction or handset receipt exists. Mocked SMS is not live evidence; OTP activates a subscription and stays disabled.

## 26. Website UX and responsive screen coverage — PARTIALLY IMPLEMENTED

Actual navigation includes `My workspace`, `Design Studio`, `Beauty Studio`, `Personal Color`, `Complete My Look`, conditional `Virtual Try-On`, `My designs`, `My SilaiID` and `Fit history`. Missing specified navigation includes `My Closet`, `AI Stylist`, `Tailoring Requests`, `Settings`, `Help` and `Shop & Discover`. Drafts use `sessionStorage` keys `silai-token`, `silai-name` and `silai-draft:${key}`. Mobile-web responsiveness was tested in B3/B4 automation; native device UX was not.

## 27. Expo mobile, AppQuest and production hardening — PLANNED

No Expo, React Native, Android, iOS or native build tree exists; `frontend/package.json` has no mobile scripts. Intended tabs are `Home | Design | Beauty | You`. AppQuest evidence in `docs/archive/APPQUEST_READINESS.md` shows mocked SMS only, no live API transaction, no proposal PDF found in the repository and no demo video found. Production hardening still requires migration rehearsal, rate limits/session protections, retention/export/deletion, private object storage, durable workers/observability, accessibility review, license clearance and explicit deployment approval.
