# Applink integration: implementation and verification

## Current evidence

The working GPU milestone was locally checkpointed as **3a3bc7c**, author/committer Tayma, before SMS implementation. No model binaries, private images, database or credentials were committed. No repository push, SMS, OTP, subscription or charging request has been made.

The official API host resolved and completed a certificate-validated TLS 1.2 handshake from this machine. This proves network reachability only. It does not prove IP provisioning, credential validity, SMS acceptance or delivery. `check_applink.py --network` performs DNS/TLS only, never HTTP API calls. Local evidence is `tmp/applink-readiness.json`.

No application ID, API password, recipient approval list or callback configuration was present in the inspected process environment or project environment files. The user has an account, but application provisioning is not complete. **No real Applink API transaction is verified.** All SMS successes in automated tests are explicitly mocked.

See [the field-by-field setup guide and unsent support draft](APPLINK_SETUP.md). This integration is ready for configured testing, not declared live or production-ready.

## AppQuest readiness snapshot (re-checked 25 November 2026)

The official AppQuest 2.0 page requires at least one working Applink API, an 8-page English proposal, a GitHub link and a demo video of at most 2 minutes; submission closes 30 November 2026 at 11:59 PM BST. Finalists must use live APIs and be production-ready by 16 December 2026. Teams have 2-4 members. The deployed URL is optional but encouraged. Official SMS, authentication, provisioning and OTP documentation still matches the contract implemented here: credentials travel in the JSON body, requests must originate from a provisioned IP, `S1000` is gateway acceptance, and successful OTP verification activates a subscription.

Current submission status: the website, backend, consented request creation, persisted status, guarded send control and mocked tests are ready. **No live Applink API transaction is verified**, so the demo must be labeled as mocked/simulated Applink behavior until a real provisioned transaction succeeds. AppLink application approval, an allowlisted backend egress IP, an approved sender, a whitelisted consenting test number, tariff/charged-party confirmation, callback ingress and explicit cost approval remain external prerequisites.

Exact remaining steps for one live test:

1. Send the unsent Team Lead support email in [APPLINK_SETUP.md](APPLINK_SETUP.md); request SMS-only provisioning, sandbox/test access, the accepted Allowed Host Address(es) format, a small test quota, approved sender, delivery reports, callback source IPs and optional inbound keyword/shortcode.
2. Confirm non-subscription transactional SMS, tariff, charged party, test allowance and the exact consenting recipient/network. Do not select Subscription, CaaS or USSD for this milestone.
3. Obtain the application ID and API key from the approved portal/registered email. Never place them in this repository, frontend or chat.
4. Provision the actual backend public egress IP in the portal and whitelist the exact E.164 test phone. Configure `APPLINK_APP_ID`, `APPLINK_PASSWORD`, `APPLINK_ALLOWED_RECIPIENTS`, optional `APPLINK_SENDER_ADDRESS`, optional `APPLINK_BASE_URL`, callback token/IPs and optional inbound settings privately on the backend only. Legacy `APPLINK_APPLICATION_ID` / `APPLINK_SOURCE_ADDRESS` names still fall back.
5. Stand up a trusted HTTPS ingress for `POST /api/v1/applink/sms/report` and, if provisioned, `/api/v1/applink/sms/receive`; it must inject the callback token after allowlisting AppLink's source IPs. Start Uvicorn with `--no-proxy-headers`.
6. Record approval of the exact recipient, preview, message count, provider/destination, tariff and charged party. Only then set `APPLINK_SMS_ENABLED=true` and restart the backend.
7. Create the request in the UI, approve the exact preview, click send once, and record gateway status/request/message IDs, provider code, matched delivery receipt and actual handset receipt separately. Reconcile any `unknown` result before any new attempt; disable sending again after the test.

Keep phone verification disabled: the official OTP reference states that a successful verification activates a subscription. Do not claim mocked SMS, DNS/TLS reachability or local request creation as a live integration.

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
| `APPLINK_APP_ID` | Approved application ID. Legacy alias `APPLINK_APPLICATION_ID` is still accepted. |
| `APPLINK_PASSWORD` | API password/key issued by AppLink, loaded privately |
| `APPLINK_SENDER_ADDRESS` | Optional approved sender/alias; omit to use provisioned default. Legacy alias `APPLINK_SOURCE_ADDRESS` is still accepted. |
| `APPLINK_BASE_URL` | Default `https://api.applink.com.bd`; override only for sandbox/testing |
| `APPLINK_ALLOWED_RECIPIENTS` | Exact consenting E.164 test recipients; comma separated; broadcasts unsupported |
| `APPLINK_SMS_ENABLED` | Default false; set true only after explicit cost/recipient/test approval |
| `APPLINK_SUBSCRIPTION_NOTIFY_ENABLED` | Default false; enables the outbound `/subscription/notify` reporter only. Inbound callback mirroring is independent. |
| `APPLINK_CALLBACK_ALLOWED_IPS` | Comma-separated IP/CIDRs allowed to call the subscription webhook. Unset skips the IP check (body credentials still required). |
| `APPLINK_TRUSTED_PROXY_HOPS` | Number of trusted proxies in front of the app; set to `1` on Render so the closest forwarded hop is used for the IP check. |
| `APPLINK_INBOUND_ENABLED` | Default false; enable only with confirmed inbound SMS provisioning |
| `APPLINK_INBOUND_KEYWORD` | Assigned keyword on shared shortcode; omit only for confirmed dedicated routing |
| `APPLINK_CALLBACK_TOKEN` | At least 32 random characters, supplied by verified ingress gateway |

`GET /sms/status` reports configuration only and does not authenticate to AppLink or claim live verification. Operator checks still required: application approval/active SMS service, whitelisted outbound host IP, supported test subscriber/network, sender, quotas, subscription requirement and tariff/charged party. The documentation includes charging errors, so never assume SMS is free even when no CaaS endpoint is used.

## Callback provisioning and security

Public HTTPS callback paths, once a deployment is approved:

- `POST /api/v1/applink/sms/report`
- `POST /api/v1/applink/sms/receive`
- `POST /api/v1/applink/webhooks/subscription` (Subscriber Notification callback)

The report route correlates the report's `requestId` against **either** gateway-issued id stored from the send response — the top-level `requestId` or the per-destination `messageId` — plus a matching destination, because the documentation does not pin which one is echoed. Exactly one record must match; a report matching neither id, or the wrong destination, returns 409 and is not falsely acknowledged as persisted. Late nonterminal receipts cannot regress a terminal delivery result. Duplicate receipts are acknowledged only after matching a stored request. Confirm the exact echoed id and provider retries during live provisioning, especially a receipt arriving before the send response is stored.

The public documentation does not specify a signed callback scheme. We therefore do not fabricate HMAC verification. Both SMS callback routes currently require a secret header AND an allowlisted socket peer. The subscription webhook differs: it authenticates the documented `applicationId`/`password` body fields and optionally enforces `APPLINK_CALLBACK_ALLOWED_IPS`, because AppLink's callback contract carries credentials rather than a shared header. Configure a trusted ingress that verifies AppLink's documented-to-you source IPs, strips any caller-supplied `X-Applink-Callback-Token`, injects the configured secret, and forwards only these routes to loopback. Restrict direct backend access. Configure `APPLINK_CALLBACK_ALLOWED_IPS` to that gateway peer, not arbitrary forwarded headers. Start Uvicorn with **`--no-proxy-headers`** for this arrangement.

If AppLink can supply an agreed authenticated header directly, confirm it and allowlist their actual callback source IPs instead. These header/IP arrangements require provisioning confirmation; they are not asserted to be native AppLink features. Do not disable authentication to make a callback appear successful. A generic tunnel exposing port 8000 without this verified ingress is insufficient.

**Token logging.** The application never logs the token (rejections print only the observed peer and the IP-check result) or the subscription body password. But a `?token=` in the registered URL is part of the request target, so standard HTTP access logs — Uvicorn's default access log, reverse proxies and hosting dashboards — will record it. Treat that as a real leak vector: terminate TLS at an ingress that strips the query token and injects `X-Applink-Callback-Token` while redacting query strings, or run Uvicorn with `--no-access-log`, and rotate the token if a log is exposed. See `docs/APPLINK_ENV_TEMPLATE.md`.

Inbound replies use `KEYWORD ACCEPT REFERENCE` or `KEYWORD DECLINE REFERENCE` when a shared shortcode needs the assigned keyword. The handler also accepts the unprefixed form for provisioned routes that strip it. Only the addressed phone and matching application may respond. Arbitrary inbound text is not stored and replies never trigger automatic outbound SMS. Masked subscriber addresses and other inbound routing conventions require explicit adaptation after provisioning confirmation.

## Subscription notifications (outbound reporter + inbound callback)

Subscription status flows in two independent directions. Neither direction can register, activate, charge or bill a subscriber, and `/subscription/send` is never called.

**Outbound reporter (disabled by default).** `POST /api/v1/applink/subscription/notify` is an authenticated, consent-gated route that calls AppLink's documented **outbound** `POST /subscription/notify` endpoint (`backend/app/applink.py`, `backend/app/subscription_api.py`). It reports an observed `REGISTERED` or `UNREGISTERED` state for one consenting subscriber and records the gateway result as `accepted`, `rejected` or `unknown`. Notifications are opt-in, idempotent by owner + `request_id`, and never automatic. `GET /api/v1/applink/subscription/status` reports configuration only; the notify route returns 409 until `APPLINK_SUBSCRIPTION_NOTIFY_ENABLED=true` and credentials are present.

**Inbound callback (safe to register).** `POST /api/v1/applink/webhooks/subscription` is the **Subscriber Notification** callback AppLink invokes when a subscriber's status or frequency changes; it is configured in the portal under the Subscription API settings (`backend/app/subscription_webhook.py`). The handler always returns HTTP 200 with `{"statusCode":"S1000","statusDetail":"Success"}`, acknowledges immediately and processes in a background task, and never calls AppLink or sends SMS. It validates the payload's documented `applicationId` + `password` with a constant-time comparison, discarding everything unless both `APPLINK_APP_ID` and `APPLINK_PASSWORD` are configured, optionally restricts the source IP via `APPLINK_CALLBACK_ALLOWED_IPS`, and stores an idempotent local mirror under record kind `subscription_status`. Duplicate events are deduplicated by `subscriberId + status + timeStamp`, the newest status wins, and event history is bounded. The password is never persisted or logged.

| Method | Path | Direction | Purpose |
|---|---|---|---|
| GET | `/applink/subscription/status` | local | Safe outbound configuration status |
| POST | `/applink/subscription/notify` | outbound | `{phone,consent:true,status,frequency,request_id}`; status report (409 unless enabled) |
| POST | `/applink/webhooks/subscription` | inbound | Subscriber Notification callback from AppLink |

Register `https://silaiid-api.onrender.com/api/v1/applink/webhooks/subscription` as the portal's **Subscriber Notification URL**. It is intentionally a different path from the outbound `/subscription/notify` route. AppLink does not sign callbacks, so the source-IP allowlist is the strongest control: set `APPLINK_CALLBACK_ALLOWED_IPS` once AppLink publishes its callback source IPs, and on Render set `APPLINK_TRUSTED_PROXY_HOPS=1` so the closest forwarded hop is used.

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

For an AppQuest-safe demo recording, use a dummy/test phone that is not a real subscriber, show the disabled send control and `/sms/status` reason, refresh the persisted `awaiting_approval` request after a backend restart, then show the PDF download. Narrate explicitly that this is a consent/preview workflow with mocked tests and that no SMS was sent. Do not present this as a live Applink transaction.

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
- **Re-verified 25 November 2026:** 27 backend tests, 3 mocked SMS UI tests (the opt-in real-workflow test was skipped because the local AI services were intentionally not started), TypeScript and production build passed again. The DNS/TLS-only readiness check passed. No SMS, OTP, subscription, charging, Qwen or try-on inference was invoked.
- **Re-verified 12 December 2026:** **89 backend tests passed** after reconciling with the rewritten `origin/main`, including 11 outbound subscription-notifier tests and 14 inbound Subscriber Notification callback tests (valid ACK + mirror, duplicate idempotency, newest-wins/non-regression, wrong appId/password discarded, unconfigured credentials discarded, IP allowlist, trusted proxy hop, malformed-schema ACK, outbound-independent mirroring). The teammate's SMS/USSD/CaaS/vision tests also pass alongside them. 23 frontend tests passed (1 opt-in real-model test skipped); TypeScript typecheck and production build passed. All new tests use mocked/isolated records; no network call, SMS, OTP, subscription or charge was made.

[Sanitized execution evidence](applink-verification.json). Live gateway acceptance, carrier delivery and a real handset reply remain blocked by provisioning, credentials, callback infrastructure and explicit approval of the specific test/cost.

## Release C channels: Bangla SMS, tailor READY, USSD menu, CaaS (12 December 2026)

All four are **off by default**, reuse the same callback gate (`APPLINK_CALLBACK_TOKEN` + `APPLINK_CALLBACK_ALLOWED_IPS`, token accepted as `?token=`), and never retry an ambiguous gateway outcome. Evidence class: **mocked HTTP contract tests only** (`backend/tests/test_applink_channels.py`, `frontend/tests/tailoring-requests.test.tsx`). No live USSD, charge, OTP or Unicode SMS has been sent.

| Channel | Flag | Endpoint(s) | Behaviour |
|---|---|---|---|
| Bangla SMS | `APPLINK_SMS_UNICODE` | `/sms/send`, `encoding: "0"` | Request `language: "bn"`; Bangla garment vocabulary; ASCII reply commands; part count stored and shown before approval; max 3 parts; refused before the send claim if the flag is off. |
| Tailor READY | `APPLINK_INBOUND_ENABLED` | `POST /api/v1/applink/sms/receive` | `READY <ref>` after `ACCEPT`; recorded as `fulfilment: ready`, `ready_via: sms`. |
| USSD menu | `APPLINK_USSD_ENABLED` | inbound `POST /api/v1/applink/ussd/receive`; outbound `/ussd/send` (`mt-cont`/`mt-fin`, `encoding: "440"`) | Tailor dials in → numbered list of their sent, open orders → Accept / Decline / Mark ready. Session state in memory, 180 s TTL (single instance). Same rules as SMS replies (`apply_tailor_action`). |
| CaaS | `APPLINK_CAAS_ENABLED`, `APPLINK_CAAS_PRICE_BDT`, `APPLINK_CAAS_ALLOWED_PAYERS` | `/caas/direct/debit` → `/caas/otp/verify`; notification `POST /api/v1/applink/caas/notify` | Customer approves the exact price and their number; AppLink sends them an OTP; on `S1000` the request is `paid` and only then can the SMS be sent (`402` otherwise). One charge per attempt; `unknown` is never retried; at most 3 attempts and 3 OTP tries. The OTP is never stored. |

### Contract gaps to confirm with AppLink before enabling

From the official docs read on 12 December 2026 (`/docs/sms`, `/docs/ussd`, `/docs/caas`, `/docs/status-codes`):

1. **Unicode SMS is undocumented.** Only `0` (text), `240` (flash) and `245` (binary) encodings are listed. Ask whether Bangla text with `encoding: "0"` is supported and how parts are billed.
2. **CaaS has no status-code table.** Only `P1003` (OTP sent) and `S1000` appear as samples. The adapter maps `S…` → paid, `P…` + `requestCorrelator` → OTP sent, `E…` → rejected, anything else → `unknown`.
3. **CaaS phone format:** examples use `tel:8801…` (no `+`); the adapter sends that form. SMS keeps `tel:+8801…` as already implemented.
4. **CaaS notification response body** is not defined; the app returns `{"statusCode":"S1000"}`.
5. **USSD session timeout and screen length** are not documented; replies are truncated to 160 ASCII characters.
6. **Masked numbers:** CaaS docs say the subscriber number "can be a masked number depending on the type of the application". If USSD `sourceAddress` is masked, tailors will see "no open orders"; confirm the app type returns real MSISDNs.
7. **SMS MO direction:** the official page describes `/sms/receive` ambiguously (pull vs push). The implemented receiver assumes AppLink pushes to the registered URL, as the hSenid Applink-as-a-Skill templates do.

### URLs to register (Render)

```
SMS delivery report : https://<service>.onrender.com/api/v1/applink/sms/report?token=<APPLINK_CALLBACK_TOKEN>
SMS receive (MO)    : https://<service>.onrender.com/api/v1/applink/sms/receive?token=<APPLINK_CALLBACK_TOKEN>
USSD receive        : https://<service>.onrender.com/api/v1/applink/ussd/receive?token=<APPLINK_CALLBACK_TOKEN>
CaaS notification   : https://<service>.onrender.com/api/v1/applink/caas/notify?token=<APPLINK_CALLBACK_TOKEN>
```
