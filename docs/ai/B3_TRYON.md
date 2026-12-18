# Release B3 — local research clothing try-on

Implemented on the existing uncommitted B1/B2 branch, without committing or pushing. Original tracked changes and untracked source files were preserved in ignored `tmp/b3-preservation/tracked.patch` and `untracked.zip` before editing. Beauty Studio and Personal Color Studio were retained, not reimplemented.

## Website workflow

1. Run the trusted loopback backend with `TRYON_RESEARCH_ENABLED=true`. Its default remains false.
2. Open http://127.0.0.1:3000, register/sign in, and use **Enable local try-on research** in the footer. Open **Virtual Try-On** in navigation.
3. Select a saved design that has an owned original inspiration photograph. Designs without a photograph cannot be generated.
4. Upload a permitted full-body photo. Both selected images must load before the approval checkbox becomes enabled. State a processing basis and explicitly approve local-only, non-commercial research. Changing an input clears approval. Server-side SHA-256 checks bind the approval to the selected image pair.
5. Generate. Actual worker phases and completed sampling steps are polled; the displayed percentage is a phase marker, not a time estimate. Loading/preprocessing can pause at a percentage. Errors and cancellation never substitute a result image.
6. Compare the original person, exact original garment, and genuine generated output. **Visualization — not a fitting guarantee.**
7. Save the result, reopen it from **Saved & recent try-ons**, or download an authenticated, verified PNG. Recent unsaved jobs also persist until explicitly deleted.
8. Delete a result to remove its job input copies/output/logs. The separately uploaded photo remains available until **Delete selected photo and its try-ons**, which cancels and removes all derived jobs as well. The source design/inspiration is preserved.

### Original garment versus customized design

Only `mode=original` is supported. The immutable job records the exact source image ID/hash and normalized person image hash. Existing Design Studio neckline, color and silhouette controls create schematic choices; they do not create an edited garment photograph. Customized mode is visibly unavailable and rejected by the API. Trying on a customized variant requires a separate, real garment-pixel editing pipeline and its own acceptance evidence.

## Actual inference evidence

Final browser-driven run used permissioned Commons evaluation images 09 (person) and 03 (garment), with attribution/license records in `data/evaluation/sources.json`. These public samples stayed local. Image 09 is cropped and does not establish full-body/face preservation quality; image 03 has a cluttered patterned background.

| Measurement | Actual value |
|---|---|
| Model | FASHN VTON v1.5, revision `7720683168567eb5a2a4c67f15116c6e29c83ded` |
| Pinned source | `7c0f10af3f91ad4048fe9729c470a13ef905d25a` |
| Device | RTX 5050 Laptop GPU, CUDA, bf16 |
| Environment | Isolated Python 3.12, torch 2.11.0+cu128, torchvision 0.26.0+cu128, transformers 4.57.1, CPU onnxruntime 1.23.2/parser 0.1.1 |
| Load / inference | 11.078 / 46.609 seconds |
| Worker total | 70.938 seconds, including imports, hash verification and preprocessing |
| Peak Torch allocated / reserved | 2,919,913,472 / 3,688,890,368 bytes; excludes other processes/non-Torch allocations |
| Settings | One-pieces, flat-lay, 20 steps, seed 42 |
| Numeric checks | All 20 steps finite; nonblank RGB standard deviations approximately 47.9 / 51.0 / 50.7 |
| Output | 485×864 PNG, SHA-256 `23e9aee80a5c8b2712f0d21db28e80af431d86276d0155cfcfcfac46729b17fc` |

This final run also passed after the actual Qwen regression had warmed its GPU weights; nvidia-smi observed about 6,810 MiB total GPU use during sampling (an observation, not a sampled peak).

Actual screenshots and sanitized timing/check evidence are retained locally under ignored `tmp/b3-playwright/`. The browser test then deleted its application photo/jobs and verified authenticated retrieval returned no remaining results. Its public-sample QA download/screenshots remain in that ignored QA directory intentionally.

### Visual and numerical limitations

The star pattern transfers, but the generated sleeves/coverage differ and the source's patterned surroundings contaminate the garment. This is not a fit, cutting, measurement, fabric or identity guarantee. One pair is not an accuracy evaluation. Diverse, clean, full-body paired samples and further fidelity review remain necessary.

An earlier browser run performed actual CUDA inference but returned an entirely black PNG. It is recorded as unusable, not successful visual try-on evidence. The exact intermittent cause was not established. Instrumented inference on the same application-normalized inputs subsequently produced the nonblank output above. The worker now checks diffusion inputs/predictions for finite values at every step, rejects uniform/blank output, and the controller independently rejects blank images. No automatic retry or fabricated image hides failure.

## Safety and runtime boundaries

- The real worker is offline (`HF_HUB_OFFLINE`, `TRANSFORMERS_OFFLINE`); it never downloads weights or uploads images. Required checkpoint hashes are verified before loading. Missing/incompatible runtime produces an error.
- Generation/upload require the explicit backend research gate and a loopback connection. Keep both Next.js and uvicorn bound to loopback; do not expose them through a public reverse proxy with this flag enabled.
- Private media/job routes enforce account ownership and return no-store media responses. Privacy deletion is still available when generation is disabled.
- The shared web GPU admission lock prevents overlapping Qwen/FASHN requests. Run **one uvicorn worker**. Independently launched experiment CLIs or model-server calls are outside that lock; do not run them concurrently.
- Database storage uses existing owner-scoped record envelopes (`tryon_photo`, `tryon_job`), without replacing existing schemas or records.
- An interrupted backend marks pending jobs failed; stale worker files cannot resurrect them. Background tasks are not a durable distributed queue. A hard crash may leave an orphan process/experiment GPU lock requiring operator inspection and cleanup after confirming the worker has stopped. Do not delete locks blindly or promise automatic resume.
- SMS, OTP, paid inference, external photo processing, commits and pushes were not performed.

## Licensing

[FASHN VTON](https://github.com/fashn-AI/fashn-vton-1.5#license), DWPose and YOLOX are Apache-2.0. The [FASHN human parser](https://github.com/fashn-AI/fashn-human-parser#license) inherits the [NVIDIA SegFormer license](https://github.com/NVlabs/SegFormer/blob/master/LICENSE), including non-commercial research/evaluation restrictions. The complete stack remains restricted to that purpose; commercial/public launch is not cleared. Existing Qwen license restrictions are unchanged.

Existing DM Sans/Manrope typography is now served from `frontend/public/fonts` with its SIL OFL notices, avoiding Google Fonts requests at runtime. The final browser run reported no external requests. No private photograph was used for the integration test.

## Verification and commands

- Backend plus lifecycle suite: **52 passed** (46 backend, 6 experiment lifecycle tests). API/component tests use explicit worker/API doubles; those are not live inference evidence.
- Frontend with actual Qwen workflow enabled: **17 passed**, including B1/B2, measurements, avatar, design correction/persistence and PDF regression.
- TypeScript and production build: passed.
- Playwright: actual local FASHN flow passed, including progress, nonblank output, compare, save/reload, download SHA-256, 390px mobile overflow check, cancellation of a second real worker, result deletion, and source/derivative erasure. No page runtime errors or external requests.
- Existing Starlette/httpx deprecation warning remains; no test failure is hidden.

PowerShell, repository root; use separate terminals and existing completed model files:

```powershell
# Existing Qwen runtime (skip if port 8010 already serves it)
./backend/scripts/start_local_vision.ps1

# Backend
Set-Location backend
$env:VISION_PROVIDER='local-server'
$env:TRYON_RESEARCH_ENABLED='true'
$env:APPLINK_SMS_ENABLED='false'
./.venv/Scripts/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-proxy-headers

# Frontend, separate terminal
Set-Location frontend
npm run build
npm run start
```

Tests, repository root; run the two real-GPU suites sequentially:

```powershell
backend/.venv/Scripts/python -m pytest backend/tests experiments/tryon/test_lifecycle.py -q
Set-Location frontend
npm run typecheck
$env:RUN_REAL_TRYON_TESTS='1'
npm run test:e2e
$env:RUN_REAL_VISION_TESTS='1'
npm test
npm run build
```

Both live suites create local test records. The real try-on browser test deletes its application photos/jobs at the end. Normal `npm test` skips the actual Qwen test unless enabled. Playwright skips real try-on unless explicitly enabled. Neither test sends SMS.

The previously requested B2 screenshots were recovered from `%TEMP%/opencode/qa/` into `tmp/b2-qa/desktop-color.png` and `mobile-color.png` and inspected. Their dress-only image has no face, so they do not resolve face-aligned draping acceptance. B1/B2 implementation was not repeated.
