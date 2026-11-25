# Applink integration: implementation and verification

## Current evidence

The working GPU milestone was locally checkpointed as **3a3bc7c**, author/committer Tayma, before SMS implementation. No model binaries, private images, database or credentials were committed. No repository push, SMS, OTP, subscription or charging request has been made.

The official API host resolved and completed a certificate-validated TLS 1.2 handshake from this machine. This proves network reachability only. It does not prove IP provisioning, credential validity, SMS acceptance or delivery. `check_applink.py --network` performs DNS/TLS only, never HTTP API calls. Local evidence is `tmp/applink-readiness.json`.

No application ID, API password, recipient approval list or callback configuration was present in the inspected process environment or project environment files. The user has an account, but application provisioning is not complete. **No real Applink API transaction is verified.** All SMS successes in automated tests are explicitly mocked.

See [the field-by-field setup guide and unsent support draft](APPLINK_SETUP.md). This integration is ready for configured testing, not declared live or production-ready.

## Existing simulation and new workflow

The legacy `/designs/{id}/share` endpoint only writes a `notification` record with `Simulated — no SMS sent`. It remains unchanged and is collapsed under an explicit simulation label in the UI. It cannot become a real send by changing environment variables.

The new provider uses the [official SMS contract](https://dev.applink.com.bd/docs/sms): fixed HTTPS endpoint, application credentials in JSON, one `tel:+880...` recipient, text encoding, and delivery receipts requested. HTTP success alone is insufficient. Both top-level and destination results must report success and provide expected IDs before a request is marked **accepted**. Acceptance is not delivery. Provider errors are recorded by code; raw messages, credentials and exception text are not exposed.

| Stage | Behavior |
|---|---|
| Confirm | Existing approved design/measurement snapshot required |
| Create request | Consent required; persists exact recipient, design version and SMS preview; sends nothing |
| Send | Separate explicit approval; requires server enablement, credentials and operator-approved recipient |
| Accepted | Gateway returned a validated acceptance with request/message IDs |
| Delivery | Protected callback matches provider message ID and destination; appends deduplicated receipt events |
| Tailor response | Optional provisioned inbound SMS; matches app, recipient, reference and normalized ACCEPT/DECLINE intent |
| Unknown | Timeout, malformed response or interrupted send; no automatic resend |

Only the approved garment summary/reference is transmitted, not names, measurements, photos, personal notes, auth tokens or public document links. Full tailoring cards remain in the existing authenticated PDF workflow. The SMS reference is not a bearer link to private records. Phone verification is NOT inferred from gateway acceptance or a tailoring reply.

Request creation is idempotent by owner/client key, with conflicts rejected. An atomic conditional database update claims a single send attempt; even concurrent sends of the same request cannot dispatch twice. Rejected/accepted/unknown requests are not retried automatically. New request keys are new billable attempts and must not be used to bypass reconciliation. This prototype is intended for one Uvicorn worker and a small explicitly approved demonstration, not bulk sending. Protect server environment access; the enable flag is an operator control, not a substitute for actual authorization.

Existing `record` JSON envelopes store `tailoring_request`; no schema migration, record deletion or database replacement is required. Raw phone numbers remain private owner-scoped records in SQLite; disk/backup access must be protected with OS permissions/encryption. This prototype does not implement application-level field encryption or production retention/deletion.

## Configuration (server only)

`.env.example` documents variables but is not loaded automatically. Never use `NEXT_PUBLIC_` for these values, put real values in shell history, or commit a real environment file.

| Variable | Requirement |
|---|---|
| `APPLINK_APPLICATION_ID` | Approved application ID |
| `APPLINK_PASSWORD` | API password/key issued by AppLink, loaded privately |
| `APPLINK_SOURCE_ADDRESS` | Optional approved sender/alias; omit to use provisioned default |
| `APPLINK_ALLOWED_RECIPIENTS` | Exact consenting E.164 test recipients; comma separated; broadcasts unsupported |
| `APPLINK_SMS_ENABLED` | Default false; set true only after explicit cost/recipient/test approval |
| `APPLINK_INBOUND_ENABLED` | Default false; enable only with confirmed inbound provisioning |
| `APPLINK_INBOUND_KEYWORD` | Assigned keyword on shared shortcode; omit only for confirmed dedicated routing |
| `APPLINK_CALLBACK_TOKEN` | At least 32 random characters, supplied by verified ingress gateway |
| `APPLINK_CALLBACK_ALLOWED_IPS` | Socket-peer gateway IP/CIDRs allowed by backend |

`GET /sms/status` reports configuration only and does not authenticate to AppLink or claim live verification. Operator checks still required: application approval/active SMS service, whitelisted outbound host IP, supported test subscriber/network, sender, quotas, subscription requirement and tariff/charged party. The documentation includes charging errors, so never assume SMS is free even when no CaaS endpoint is used.

## Callback provisioning and security

Public HTTPS callback paths, once a deployment is approved:

- `POST /api/v1/applink/sms/report`
- `POST /api/v1/applink/sms/receive`

The report route uses the provider's `messageId` to correlate the report's `requestId`, plus matching destination. Late nonterminal receipts cannot regress a terminal delivery result. Duplicate receipts are acknowledged only after matching a stored request. An unmatched report returns 409 and is not falsely acknowledged as persisted. Confirm provider retries and ID mapping during live provisioning, especially a receipt arriving before the send response is stored.

The public documentation does not specify a signed callback scheme. We therefore do not fabricate HMAC verification. Both callback routes currently require a secret header AND an allowlisted socket peer. Configure a trusted ingress that verifies AppLink's documented-to-you source IPs, strips any caller-supplied `X-Applink-Callback-Token`, injects the configured secret, and forwards only these routes to loopback. Restrict direct backend access. Configure `APPLINK_CALLBACK_ALLOWED_IPS` to that gateway peer, not arbitrary forwarded headers. Start Uvicorn with **`--no-proxy-headers`** for this arrangement.

If AppLink can supply an agreed authenticated header directly, confirm it and allowlist their actual callback source IPs instead. These header/IP arrangements require provisioning confirmation; they are not asserted to be native AppLink features. Do not disable authentication to make a callback appear successful. A generic tunnel exposing port 8000 without this verified ingress is insufficient.

Inbound replies use `KEYWORD ACCEPT REFERENCE` or `KEYWORD DECLINE REFERENCE` when a shared shortcode needs the assigned keyword. The handler also accepts the unprefixed form for provisioned routes that strip it. Only the addressed phone and matching application may respond. Arbitrary inbound text is not stored and replies never trigger automatic outbound SMS. Masked subscriber addresses and other inbound routing conventions require explicit adaptation after provisioning confirmation.

## Phone verification boundary

Authenticated status/request/verify interfaces and a disabled UI are implemented. Both mutating routes return 409 without external calls and never claim a number is verified. The [official OTP documentation](https://dev.applink.com.bd/docs/otp) says successful verification activates a subscription. Therefore this integration contains **no outbound OTP implementation**. Enabling SMS does not enable OTP. Obtain explicit subscription/billing approval and a confirmed verification design, or choose a separately approved non-subscription provider later.

## Authenticated API and UI demonstration

All paths below are under `/api/v1`:

| Method | Path | Purpose |
|---|---|---|
| GET | `/sms/status` | Safe configuration status |
| POST | `/designs/{id}/tailoring-requests` | `{phone,consent:true,version,request_id}`; creates preview only |
| GET | `/tailoring-requests` | Owner's persisted requests |
| GET | `/tailoring-requests/{id}` | Retrieve persisted status |
| POST | `/tailoring-requests/{id}/send` | `{approved:true}`; guarded potentially billable operation |
| GET | `/phone-verification/status` | Disabled status |
| POST | `/phone-verification/request` | Disabled, no OTP |
| POST | `/phone-verification/verify` | Disabled, no subscription |

Open http://127.0.0.1:3000, register/sign in, approve measurements and confirm a design. Its review/export screen contains **Send a tailoring request**. Enter a consenting test tailor number, approve sharing and create the request. Inspect the preview. The send button stays disabled in the current environment. Refresh retrieves persisted status; gateway status and tailor response are shown separately. Reopen the saved design to retrieve prior requests.

Before a live test, record approval of the exact recipient, preview, message count, provider/destination, tariff and charged party. Configure credentials privately on the provisioned sending server. Only then enable SMS, restart the backend, approve the preview and click send once. Record gateway IDs, provider code, matched delivery receipt, and actual handset receipt separately. If inbound is provisioned, send the reply from that phone and verify persisted status after restart. On timeout/unknown, reconcile with AppLink before any new send. Disable sending again after the approved test.

## Commands and verification

```powershell
cd D:\GitHubProjects\SilaiID
backend/.venv/Scripts/python backend/scripts/check_applink.py --network --output tmp/applink-readiness.json
backend/.venv/Scripts/python -m pytest -q backend/tests
cd frontend
npm.cmd test
npm.cmd run typecheck
npm.cmd run build
# All local services running; uses REAL garment AI, never live SMS:
$env:RUN_REAL_VISION_TESTS='1'
npm.cmd run test:real
```

The backend and SMS UI tests use mock providers/transports and isolated test records; they are not live API evidence. `RUN_REAL_VISION_TESTS` opts into the existing real garment-model workflow, not a billable SMS test. DNS/TLS checks do not count as an API transaction.

## Executed regression results

- **27 backend tests passed**, including the original authentication, measurement snapshots, upload/privacy, garment vision and PDF tests, plus mocked AppLink transport, consent, owner isolation, idempotency, concurrent duplicate sends, gateway errors, uncertain outcomes, callback authentication/correlation/replay, inbound keyword/replies, crash recovery and disabled OTP. One upstream Starlette/httpx deprecation warning remains.
- **3 mocked SMS component tests passed**. These are explicit mocks, not live SMS.
- **1 opt-in real garment workflow passed** against actual React/HTTP/local model/database/PDF, extended to create a real local tailoring request and verify the SMS send control remained disabled. Combined Vitest run: **4 passed**. A normal run without opt-in skips the real model test.
- TypeScript and Next production build passed.
- After restarting the final backend, the new unsent request was read via a separate SQLite connection and authenticated frontend proxy; the successful real AI job and PDF remained retrievable. No SMS send endpoint was invoked in this live local test.
- No browser surface is connected: this is jsdom/HTTP verification, not visual native browser acceptance. Application remains available at http://127.0.0.1:3000.

[Sanitized execution evidence](applink-verification.json). Live gateway acceptance, carrier delivery and a real handset reply remain blocked by provisioning, credentials, callback infrastructure and explicit approval of the specific test/cost.
