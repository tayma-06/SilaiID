# AppQuest 2.0 readiness report

Prepared 26 November 2026 from repository evidence and the already-checked official AppLink/AppQuest documentation recorded in `docs/applink/APPLINK_INTEGRATION.md` and `docs/applink/applink-verification.json`. No new external API, SMS, OTP, subscription, charging, model download or GPU inference call was made for this report.

## Official requirement snapshot

| Requirement | Official evidence recorded locally | Current state |
|---|---|---|
| At least one working Applink API | Required for submission; live APIs required for finalists | **Not met as live evidence.** Adapter and mocked tests exist; no real transaction. |
| 8-page English proposal | Required | **Not found in repository.** `docs/product/PRODUCT_BLUEPRINT.md` and `docs/product/PRODUCT_SCOPE.md` are useful source material, not the proposal file. |
| GitHub repository link | Required | `origin` is `https://github.com/tayma-06/SilaiID.git`; local `main` is ahead by one commit and was not pushed. |
| Demo video, maximum 120 seconds | Required | **Not found in repository.** No `.mp4`, `.mov` or `.webm` file was found. |
| Submission deadline | `2026-11-30T23:59:00+06:00` — 30 November 2026, 11:59 PM Bangladesh time | Pending; portal note says confirm directly because a stale “Not yet open” widget was observed during retrieval. |
| Finalist production-ready live APIs | `2026-12-16` | Not met; live provisioning and commercial/licensing gates remain. |
| Team size | 2–4 members; no solo entries | Team composition not recorded in repository. |
| Deployed URL | Optional but encouraged | No public deployment is claimed or configured. |

## What is working and safe to demonstrate now

The local loopback application can demonstrate the consented, persisted, **un-sent** tailoring workflow and the recently verified product slice:

1. Register/sign in and show account isolation.
2. Approve a measurement version in **My SilaiID**, including cm/inch conversion.
3. Create a design from a permissioned sample, review/correct recognized attributes if the local Qwen server is running, and confirm a version.
4. Download the versioned tailoring PDF.
5. Create a tailoring request with explicit recipient consent and exact SMS preview. Refresh after a backend restart to show `awaiting_approval` persistence.
6. Show the send control disabled and `/api/v1/sms/status` reason. State clearly that SMS is mocked/simulated and no message was sent.
7. If using B3, run only on trusted loopback with permissioned public samples and state that the output is **Visualization — not a fitting guarantee**. For the B4 demo, reuse the verified existing B3 result; do not start new inference.
8. Show B1 landmark-based makeup, B2 manual palette exploration, and B4 as a linked-record styling board. Do not describe B4 as generated full-body beauty try-on.

This demo is honest AppQuest-safe material, but it does **not** satisfy the “working Applink API” requirement until a real provisioned API transaction succeeds.

## Current verification evidence

| Check | Command or source | Result |
|---|---|---|
| Backend plus try-on lifecycle | `backend/.venv/Scripts/python -m pytest backend/tests experiments/tryon/test_lifecycle.py -q` | `55 passed, 1 warning in 22.59s` |
| Frontend unit tests | `npm.cmd test` in `frontend` | `19 passed | 1 skipped (20)` |
| TypeScript | `npm.cmd run typecheck` in `frontend` | passed |
| Production build | `npm.cmd run build` in `frontend` | passed; Next.js `16.4.6` Turbopack |
| B4 opt-in browser acceptance | `$env:RUN_B4_TESTS='1'; $env:SILAI_TEST_ORIGIN='http://127.0.0.1:3000'; npm.cmd run test:e2e -- complete-look.spec.ts` | `1 passed (12.1s)`; no external/inference requests |
| B3 real research evidence | `docs/ai/B3_TRYON.md`, `tmp/b3-playwright/evidence.json` | Real local CUDA output, with artifacts and non-commercial parser restriction |
| AppLink readiness | `docs/applink/applink-verification.json`, `docs/applink/APPLINK_INTEGRATION.md` | DNS/TLS reachability only; `live_applink_transaction_verified: false`; `sms_sent: false` |

Historical evidence must not be added to these counts as if it were a new run. Mocked AppLink tests, component doubles and DNS/TLS checks are separate evidence classes.

## Live Applink blockers

All of the following remain external prerequisites before any real send:

- SMS-only AppLink application provisioning and approval.
- Application ID and API password configured privately on the backend only.
- Backend public egress IP provisioned in AppLink Allowed Host Address(es).
- Exact consenting E.164 test number operator-whitelisted and locally allowlisted.
- Approved sender/alias, tariff, charged party, test allowance and non-subscription confirmation.
- Public HTTPS delivery-report and optional inbound callback ingress with token/IP gating.
- Written approval for exact recipient, preview, message count, provider/destination and cost.
- Reconciliation procedure for `unknown` outcomes before any retry.

No credentials, recipient list or tokens are stored in this repository. `.env.example` documents server-only variables and keeps `APPLINK_SMS_ENABLED=false` by default; it is not auto-loaded.

## Product and licensing readiness

| Area | Readiness |
|---|---|
| Tailoring MVP and measurement identity | Locally implemented and tested. |
| Garment recognition | Real local Qwen evidence exists, but exact accuracy is limited and upstream commercial permission is unresolved. |
| B3 try-on | Genuine local research output exists; parser is non-commercial research/evaluation only; quality and licensing prevent public/commercial launch. |
| B4 styling board | Automated browser acceptance passed; no human visual inspection; not a generated full-body composite. |
| Expo Android/iOS | Not implemented; responsive website is not a native app. |
| Wardrobe, stylist, discovery, foundation, anchored accessories | Planned, not implemented. |
| Public deployment | Not configured or approved. |

## Submission checklist before recording or submitting

1. Confirm AppQuest portal status directly; the local evidence contains a stale-widget note.
2. Prepare the required 8-page English proposal; do not assume blueprint docs satisfy it.
3. Record a ≤120-second demo from loopback or an explicitly approved deployment; narrate the mocked Applink boundary.
4. Obtain team-member confirmation; AppQuest requires 2–4 members.
5. Resolve the live Applink provisioning checklist if claiming a working API. If not resolved, present the demo as implementation readiness with mocked SMS, not as a live transaction.
6. Push to GitHub only with explicit owner authorization; the current branch is ahead by one local commit with substantial preserved uncommitted work.
7. Do not enable SMS, OTP, subscription, charging, public reverse proxying, `TRYON_RESEARCH_ENABLED` exposure, or paid GPU use without explicit approval.

## Exact source documents

- `docs/applink/APPLINK_INTEGRATION.md` — implementation, configuration, live-test steps and safety boundaries.
- `docs/applink/APPLINK_SETUP.md` — field-by-field setup and unsent support draft.
- `docs/applink/applink-verification.json` — sanitized AppQuest and network evidence.
- `docs/ai/B3_TRYON.md` — real local try-on evidence and licensing limits.
- `docs/ai/B4_COMPLETE_MY_LOOK.md` — verified B4 workflow, tests and screenshots.
- `docs/archive/PROJECT_HANDBOOK_SOURCE.md` — source-grounded 27-section handbook input.
