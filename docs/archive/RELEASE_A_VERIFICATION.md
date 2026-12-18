# Release A incremental verification — 2026-11-26

The supplied blueprint and UX specification are preserved in this directory. This checkpoint implements a focused subset; it does not complete all twenty screens or the full cross-platform platform.

## Implemented changes

- Measurement unit changes convert values and clear approval; guidance distinguishes shoulder width and preferred garment dimensions.
- Construction details and optional finished garment dimensions persist in drafts and immutable confirmed versions.
- Authenticated PDF preview/export contains a visual reference/front/back schematic sheet and a separate measurement/construction sheet. Missing dimensions, ease, seam allowance and hidden back details are not inferred. Unsupported rendering is disclosed; long instructions may add pages.
- Saved approximate 2D avatar settings snapshot an owned approved measurement version and explicit height. Estimated front/side/back views and optional silhouette overlay are visualizations, not reconstruction, cloth simulation or fit prediction.
- Navigation and reload within the same authenticated tab preserve the editor draft. Opening a different design or creating a new one prompts before discarding edits. Fitting-feedback selection has independent state.
- Existing JSON record storage retained; new optional design fields and `avatar` record kind require no schema replacement or destructive migration.

## Verification results

| Check | Result |
|---|---|
| Backend pytest | 29 passed, isolated temporary DB/uploads |
| Isolated try-on lifecycle tests | 5 passed; process doubles, not inference evidence |
| Frontend with live workflow enabled | 7 passed: 6 component/unit tests and 1 actual HTTP/Qwen workflow |
| TypeScript | Passed |
| Production build | Passed |
| PDF visual inspection | Two pages inspected, including actual uploaded reference and corrected construction; no clipping observed |
| Native browser/device inspection | Unavailable: browser automation inventory returned no browsers/apps; jsdom is not a screenshot or native device test |
| SMS / OTP / push | None performed |

One existing Starlette/httpx deprecation warning remains; no test failures. The guarded SMS component tests use explicit mocks and do not demonstrate live Applink delivery.

The real frontend/API test registered a local test account, saved measurements and avatar settings, uploaded permitted evaluation image 08, ran the unchanged local Qwen provider, corrected its neckline to Square, saved construction/finished dimensions, verified navigation and full React remount recovery of an unsaved edit, confirmed a version, retrieved the real PDF, and created an unsent tailoring request. Genuine Qwen output: kurti, straight silhouette, round neckline, three-quarter sleeves, red; uncertain fields were retained for user review. Design snapshot retained body bust 90 cm and requested finished bust 98 cm separately. Request remained `awaiting_approval`, with no provider message ID.

Actual local FASHN inference also succeeded; see [research evidence and limitations](../../experiments/tryon/README.md). Visual artifacts and noncommercial parser licensing keep it outside Design Studio. Existing Qwen commercial-use licensing and limited evaluation accuracy remain open issues.

## Run locally

Website: **http://127.0.0.1:3000**. Register using Sign in → Create my workspace (name, email and password of at least eight characters). Existing accounts and data are retained.

PowerShell from the repository root, separate terminals:

```powershell
# Terminal 1: existing verified Qwen runtime, NVIDIA Vulkan1
./backend/scripts/start_local_vision.ps1

# Terminal 2
Set-Location backend
$env:VISION_PROVIDER='local-server'
$env:APPLINK_SMS_ENABLED='false'
./.venv/Scripts/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-proxy-headers

# Terminal 3
Set-Location frontend
npm run build
npm run start
```

If those ports already serve this project, use the running services. Do not start duplicate instances. For testing from the repository root:

```powershell
backend/.venv/Scripts/python -m pytest backend/tests experiments/tryon/test_lifecycle.py -q
Set-Location frontend
npm run typecheck
$env:RUN_REAL_VISION_TESTS='1' # Requires the three services; runs actual local inference, no SMS
npm test
npm run build
```

Normal `npm test` skips only the opt-in real-model workflow. A fresh backend test environment also needs `backend/requirements-dev.txt` for PDF inspection.

## Manual walkthrough

1. Register/sign in, open My SilaiID, enter and approve measurements, then save a version. Switch units before approval to check conversion.
2. Supply height in My fit avatar, choose a view/base, save settings, and reload them. Review the explicit approximation limits.
3. Open Design Studio, upload a permitted garment photograph, choose Analyze garment, correct suggestions and explicitly approve them.
4. Customize supported visual controls. Open Construction & finished dimensions and record known construction decisions. Leave unknowns blank.
5. Save draft. Navigate away/back or reload within the same tab; verify the draft remains. Review, choose the measurement version and confirm.
6. Preview confirmed PDF or download the tailoring card. Check original reference, confirmed choices, separate body/garment dimensions and unresolved questions. Draft changes need another confirmation to change the PDF.
7. Optional: create a consented tailoring request. Live send remains disabled; this is not handset-delivery evidence. Applink requires provisioning, credentials and explicit approval of the concrete send/cost; see [APPLINK_SETUP.md](../applink/APPLINK_SETUP.md).

Beauty, complete Looks, wardrobe, grounded LLM stylist, discovery and Expo remain future release slices. No decorative placeholders were added for them.
