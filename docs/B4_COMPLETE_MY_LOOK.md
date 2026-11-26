# Release B4 — Complete My Look

Status: `PARTIALLY IMPLEMENTED` on responsive web; verified by automated browser acceptance on 26 November 2026. B4 is a private styling board over existing owned records. It does **not** render a generated full-body beauty composite, start inference, create accessory products, or copy private media.

Original uncommitted work was preserved before verification. No commit, push, SMS, OTP, paid API call, model download, or new GPU inference was performed in this continuation.

## What B4 actually does

A user signs in and combines:

- a saved design draft or confirmed version with an immutable snapshot of its visible attributes;
- the original inspiration photograph referenced by that design;
- an optional saved B1 Beauty Studio look and its private preview;
- optional saved B2 personal-color preferences, snapshotted only when explicitly requested;
- an optional compatible, genuine B3 try-on result for the **exact original garment**;
- editable accessory color/family ideas, occasion, and notes.

The board saves references and snapshots. It never copies inspiration images, beauty previews, try-on outputs, measurements, or private source records into the `complete_look` record. The UI states: **A styling board, not a generated full-body beauty try-on.**

## User journey

1. Open **Complete My Look** from the authenticated workspace navigation.
2. Select a saved garment and version. The original inspiration image loads through an owner-checked private route.
3. Use **Return to Beauty Studio** to open a saved makeup look, then **Complete this makeup look** to carry it back.
4. Use **Open Personal Color Studio**, then **Complete a look with saved colors** to carry palette intent back. The palette is snapshotted at save time, not silently updated later.
5. Optionally attach a compatible B3 result. Only succeeded jobs with `real_inference=true`, a matching design/source image, a retained verified result file, and the expected SHA-256 are offered.
6. Suggest editable color ideas from the outfit and palette. These are color/family suggestions only; no products, availability, prices or anchored accessory rendering are implied.
7. Add occasion and notes, save privately, then reopen, edit, duplicate or delete the board.
8. If a linked preview is later deleted, reopening the board shows `Linked image is unavailable or was deleted.` instead of a cached or substituted image.

On narrow viewports the controls move into an accessible bottom sheet with body scroll lock, Escape handling, focus restoration, a simple Tab focus loop, and no horizontal overflow.

## Source files

| Area | Files |
|---|---|
| API and validation | `backend/app/complete_look_api.py` |
| Route installation | `backend/app/main.py` |
| Private QA setup | `backend/scripts/prepare_b4_qa.py` |
| Backend contract tests | `backend/tests/test_complete_look.py` |
| Frontend board | `frontend/app/components/CompleteMyLook.tsx` |
| Frontend contract tests | `frontend/tests/complete-look.test.tsx` |
| Opt-in browser acceptance | `frontend/e2e/complete-look.spec.ts` |
| Playwright configuration | `frontend/playwright.config.ts` |
| Final local evidence | `tmp/b4-qa/evidence.json`, `tmp/b4-qa/final/*.png` |

## API contracts

All paths are under `/api/v1` and require the existing bearer session.

| Method and path | Purpose |
|---|---|
| `GET /complete-looks/options` | Owner's saved designs with snapshots/image paths, available beauty looks, compatible genuine try-ons, and current palette. |
| `GET /complete-looks` | Owner's boards, sorted by update time, with availability flags and private media URLs. |
| `POST /complete-looks` | Create a board from strict `CompleteLookRequest`. |
| `GET /complete-looks/{id}` | Reopen one owner-scoped board. |
| `PUT /complete-looks/{id}` | Edit a board while preserving created time and immutable snapshots where appropriate. |
| `POST /complete-looks/{id}/duplicate` | Create an independent board named with ` (copy)`. |
| `DELETE /complete-looks/{id}` | Delete only the board; source media remain. |
| `GET /complete-looks/{id}/media/{role}` | Private `outfit`, `makeup` or `tryon` preview with `Cache-Control: private, no-store`. |

Request fields are strictly validated: `name`, `design_id`, `design_version`, optional `beauty_look_id`, optional `tryon_job_id`, `palette_action` (`keep`, `current`, `none`), accessory entries for `bag`, `shoes`, `jewelry`, `scarf` and `glasses`, `occasion`, and `notes`. Invalid extra keys, bad hex colors, impossible versions, foreign records, unavailable beauty previews, and invalid try-on references are rejected.

## Storage and privacy

- New record kind: `complete_look`, stored in the existing owner-scoped `record(id,owner,kind,payload)` table; no destructive schema replacement.
- A board stores immutable `design_snapshot`, optional `palette_snapshot`, retained linked IDs, editable accessory ideas, `occasion`, `notes`, timestamps, and an explicit `representation` string.
- The API derives availability by checking live ownership, retained files, job state, exact hashes and path containment at read time.
- Deleted linked records remain visibly unavailable on an existing board; they are not silently replaced. A new/changed reference must be valid.
- Cross-account board reads, writes, duplication, deletion and media access return `404`.
- Board deletion does not delete source images, designs, beauty looks, try-on jobs or their media.

## Verification evidence

Commands were run from `D:\GitHubProjects\SilaiID` unless noted.

| Check | Command | Result |
|---|---|---|
| Backend and try-on lifecycle | `backend/.venv/Scripts/python -m pytest backend/tests experiments/tryon/test_lifecycle.py -q` | `55 passed, 1 warning in 22.59s` |
| Frontend unit tests | `npm.cmd test` in `frontend` | `19 passed | 1 skipped (20)`; `7 passed | 1 skipped (8)` files |
| TypeScript | `npm.cmd run typecheck` in `frontend` | passed |
| Production build | `npm.cmd run build` in `frontend` | passed; Next.js `16.4.6` Turbopack; route `/` |
| B4 browser acceptance | `$env:RUN_B4_TESTS='1'; $env:SILAI_TEST_ORIGIN='http://127.0.0.1:3000'; npm.cmd run test:e2e -- complete-look.spec.ts` in `frontend` | `1 passed (12.1s)` |

The Playwright test used `tmp/b4-qa/session.json`, created by a separate isolated QA account. `backend/scripts/prepare_b4_qa.py` requires the verified real B3 evidence hash and permissioned Commons samples, refuses pending analysis/try-on jobs, and performs no GPU inference or external HTTP. The browser route aborts `POST` requests ending in `/analyze` or `/start` and all non-loopback requests. Final evidence records empty `runtime_errors`, `external_requests` and `inference_requests`; complete-look ID `d68819b87a3569753b974321`.

The acceptance covered sign-in, empty state, all four source handoffs, actual B1 browser landmark detection/renderer, palette snapshot, accessory controls, valid B3 reuse, save, private image loading, reload persistence, update, duplicate, delete, mobile sheet, no horizontal overflow, and safe deletion of a linked beauty preview.

### Screenshots

Evidence is under ignored `tmp/b4-qa/final/`:

- `desktop-empty.png` — `1440 x 900`
- `desktop-garment.png` — `1440 x 900`
- `desktop-makeup.png` — `1440 x 900`
- `desktop-colors-accessories.png` — `1440 x 900`
- `desktop-saved.png` — `1440 x 900`
- `mobile-look.png` — `390 x 844`
- `mobile-controls.png` — `390 x 844`

Automated checks verified DOM width limits, control-sheet scroll bounds, PNG decoding, expected dimensions, non-blank light cream/sage pixel statistics, and no blank/black output. `human_visual_inspection` is explicitly `false` in `tmp/b4-qa/evidence.json`; do not describe these as human-reviewed screenshot acceptance.

## Local run instructions

Use separate loopback terminals. Keep `TRYON_RESEARCH_ENABLED` enabled only for trusted local research.

```powershell
# Terminal 1: existing Qwen runtime if not already serving port 8010
./backend/scripts/start_local_vision.ps1

# Terminal 2: backend
cd backend
$env:VISION_PROVIDER='local-server'
$env:TRYON_RESEARCH_ENABLED='true'
$env:APPLINK_SMS_ENABLED='false'
.\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-proxy-headers

# Terminal 3: frontend
cd frontend
npm run build
npm run start
```

For a new isolated B4 QA account after the verified B3 artifacts exist:

```powershell
backend/.venv/Scripts/python backend/scripts/prepare_b4_qa.py
cd frontend
$env:RUN_B4_TESTS='1'
npm.cmd run test:e2e -- complete-look.spec.ts
```

## Boundaries and next gates

- Accessory entries are editable color/family ideas. There are no anchored glasses, ear or neck accessory overlays, licensed product assets, availability, prices, or retailer links.
- B4 does not generate a combined beauty image. It lays out existing original-garment, makeup and try-on records beside user-entered styling notes.
- B3 attachments depict the original garment only; Design Studio SVG choices do not alter those pixels.
- Palette snapshots are user-selected styling preferences, not diagnosis or automated undertone classification.
- Foundation shade exploration, digital wardrobe, grounded LLM stylist, occasion plans with real owned items, product discovery, native Expo screens, and public deployment remain separate planned slices.
- Human visual review on diverse images/devices and commercial licensing clearance for Qwen/FASHN remain outstanding.
