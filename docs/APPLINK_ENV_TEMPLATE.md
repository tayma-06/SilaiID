# AppLink configuration reference and environment template

One consolidated, copy-paste-ready reference for every supported AppLink
setting in silaiD. Nothing in this file is auto-loaded. `.env.example` is
documentation only; export the values into the backend process environment
(for example through Render's dashboard), never commit real values.

Evidence labels used throughout:

- **[Official]** — matches the AppLink developer documentation read on the
  dates recorded in `docs/APPLINK_INTEGRATION.md` (`/docs/sms`, `/docs/ussd`,
  `/docs/caas`, `/docs/subscription`, `/docs/status-codes`, provisioning and
  authentication pages).
- **[Implementation]** — behaviour implemented in this repository. It may be
  stricter than the documentation, or it may encode an assumption that still
  needs confirming with AppLink.
- **[Unverified]** — not proven against a live AppLink account. Do not treat
  any local test, mock, DNS or TLS check as live evidence.

> **Do not enable real SMS, charging, subscriptions or USSD** until the
> operator approval steps in [Safe activation](#safe-activation) are recorded.
> All four channels default to off. This document deliberately contains no IP
> addresses, prices, keywords, sender aliases or credentials; those are
> obtained from AppLink/your operator and entered privately.

## Environment variables

Formats and required/optional status are enforced by
`backend/app/applink.py`, `backend/app/tailoring_api.py`,
`backend/app/subscription_api.py`, `backend/app/subscription_webhook.py` and
`backend/app/applink_channels_api.py`.

| Variable | Required for | Source of the value | Format / safe default |
|---|---|---|---|
| `APPLINK_APP_ID` | Every channel and every callback | AppLink portal/approval email | Opaque string. Placeholder `<app-id>`; leave unset until issued. |
| `APPLINK_APPLICATION_ID` | Legacy alias for `APPLINK_APP_ID` | Same | Used only when `APPLINK_APP_ID` is unset. |
| `APPLINK_PASSWORD` | Every channel and every callback (also the subscription webhook body credential) | AppLink approval email | Secret, loaded privately. Placeholder `<api-password>`; never commit. |
| `APPLINK_SENDER_ADDRESS` | Optional for SMS | AppLink-approved alias | Omit to use the provisioned default. Placeholder `<approved-sender>`. |
| `APPLINK_SOURCE_ADDRESS` | Legacy alias for `APPLINK_SENDER_ADDRESS` | Same | Used only when the new name is unset. |
| `APPLINK_BASE_URL` | Optional everywhere | AppLink docs | Default `https://api.applink.com.bd`. Override only for a sanctioned sandbox. |
| `APPLINK_ALLOWED_RECIPIENTS` | Required for SMS/`can_send` | Operator-approved test numbers | Comma-separated, **leading `+` required**, `+8801[3-9]\d{8}`. Placeholder `+8801XXXXXXXXX,+8801YYYYYYYYY`. |
| `APPLINK_SMS_ENABLED` | SMS sending | Operator decision | `true`/`false`, default **`false`**. |
| `APPLINK_SMS_UNICODE` | Bangla SMS | AppLink confirmation of Unicode support | `true`/`false`, default **`false`**. **[Unverified]** Unicode is undocumented. |
| `APPLINK_SUBSCRIPTION_NOTIFY_ENABLED` | Outbound `/subscription/notify` reporter | Operator decision | `true`/`false`, default **`false`**. |
| `APPLINK_INBOUND_ENABLED` | Inbound SMS (`ACCEPT`/`DECLINE`/`READY`) | Confirmed inbound provisioning | `true`/`false`, default **`false`**. |
| `APPLINK_INBOUND_KEYWORD` | Inbound SMS on a shared shortcode | Assigned keyword from AppLink | Optional; `[A-Z][A-Z0-9]{0,14}` when set. Placeholder `<KEYWORD>`. |
| `APPLINK_CALLBACK_TOKEN` | SMS report, SMS receive, USSD receive, CaaS notify | You generate it | **≥ 32 chars** random secret. Placeholder `<32-plus-char-secret>`. **Not used by the subscription webhook** (see below). |
| `APPLINK_CALLBACK_ALLOWED_IPS` | All non-subscription callbacks; strongest control for the subscription webhook | AppLink-published callback source IPs / your verified ingress peer | Comma-separated IP/CIDR via `ipaddress.ip_network`. Empty here blocks the token-gated callbacks; for the subscription webhook empty **skips** the IP check (body credentials still required). Placeholder `<applink-cidr-1>,<applink-cidr-2>`. |
| `APPLINK_TRUSTED_PROXY_HOPS` | Callback source-IP checks behind a proxy | Hosting topology | Integer. `0` local/loopback; **`1` on Render**. Default `0`. |
| `APPLINK_USSD_ENABLED` | USSD menu | AppLink USSD provisioning | `true`/`false`, default **`false`**. |
| `APPLINK_CAAS_ENABLED` | Charging as a Service | Explicit billing approval | `true`/`false`, default **`false`**. |
| `APPLINK_CAAS_PRICE_BDT` | CaaS payment | Operator-approved price | `\d{1,3}\.\d{2}`, > 0, e.g. `5.00`. Placeholder `<0.00>`; do not invent a price. |
| `APPLINK_CAAS_ALLOWED_PAYERS` | CaaS test charging | Consenting test payers | Comma-separated `+8801[3-9]\d{8}` with leading `+`. Placeholder `+8801XXXXXXXXX`. |
| `APPLINK_CAAS_INSTRUMENT` | Optional for CaaS | AppLink docs | Default literal `Mobile Account`. |

Legacy aliases are accepted only when the current variable is unset:
`APPLINK_APPLICATION_ID` → `APPLINK_APP_ID`, `APPLINK_SOURCE_ADDRESS` →
`APPLINK_SENDER_ADDRESS` **(both [Implementation])**.

Minimal copy-paste skeleton (replace every `<...>`; keep booleans off):

```dotenv
APPLINK_APP_ID=<app-id>
APPLINK_PASSWORD=<api-password>
APPLINK_SENDER_ADDRESS=<approved-sender-or-blank>
APPLINK_BASE_URL=https://api.applink.com.bd

APPLINK_ALLOWED_RECIPIENTS=+8801XXXXXXXXX
APPLINK_CAAS_ALLOWED_PAYERS=+8801XXXXXXXXX
APPLINK_CALLBACK_ALLOWED_IPS=<applink-cidr-1>,<applink-cidr-2>
APPLINK_CALLBACK_TOKEN=<32-plus-char-secret>
APPLINK_TRUSTED_PROXY_HOPS=1

APPLINK_SMS_ENABLED=false
APPLINK_SMS_UNICODE=false
APPLINK_SUBSCRIPTION_NOTIFY_ENABLED=false
APPLINK_INBOUND_ENABLED=false
APPLINK_INBOUND_KEYWORD=
APPLINK_USSD_ENABLED=false
APPLINK_CAAS_ENABLED=false
APPLINK_CAAS_PRICE_BDT=<0.00>
APPLINK_CAAS_INSTRUMENT=Mobile Account
```

## Render environment configuration

`render.yaml` already declares the AppLink keys. Secrets use `sync: false`, so
Render asks for them when the Blueprint is applied instead of storing them in
git. **[Implementation]**

- Keep `APPLINK_SMS_ENABLED=false`, `APPLINK_SUBSCRIPTION_NOTIFY_ENABLED=false`,
  `APPLINK_INBOUND_ENABLED=false`, `APPLINK_USSD_ENABLED=false`,
  `APPLINK_CAAS_ENABLED=false` until activation is approved.
- Set `APPLINK_TRUSTED_PROXY_HOPS=1` on Render so the closest
  `X-Forwarded-For` hop is checked instead of the proxy socket peer.
- Render's Dockerfile runs `uvicorn` **without** `--no-proxy-headers`. If your
  callback architecture depends on your own trusted ingress stripping
  `X-Forwarded-For`, start Uvicorn with `--no-proxy-headers` and keep the app
  on loopback behind that ingress (see `docs/APPLINK_INTEGRATION.md`).
- Never put AppLink values behind `NEXT_PUBLIC_` and never send them to the
  frontend.

## AppLink developer portal configuration

**[Official]** unless marked otherwise. Exact labels can drift; confirm in the
portal.

- **Application name/description**: use the drafts in `docs/APPLINK_SETUP.md`.
- **Allowed Host Address(es)**: the public **outbound** IP/CIDR of the server
  that calls AppLink (Render egress), not localhost, private LAN, the AppLink
  API destination, or a domain name.
- **Whitelisted numbers**: the exact consenting E.164 test numbers, mirrored in
  `APPLINK_ALLOWED_RECIPIENTS` / `APPLINK_CAAS_ALLOWED_PAYERS`.
- **API selection**: SMS only for the first milestone. Do not enable
  Subscription, CaaS or USSD just because a tutorial shows them.
- **Mobile Terminated SMS**: outbound SMS capability; request approval.
- **Default sender / sender aliases**: use only what AppLink approves.
- **Delivery reports**: enable and register the report callback URL.
- **Mobile Originated SMS**: optional; needs inbound service, receiving URL and
  keyword/shortcode routing.
- **Traffic limits**: request a small test quota.
- **Subscription API → Subscriber Notification** (when provisioned): register
  the subscription webhook URL. It only mirrors status; the backend never calls
  `/subscription/send`. **[Implementation]** that it cannot subscribe/charge.
- **CaaS / USSD**: provision only after explicit billing/charging approval.

## Callback URLs to register

Replace `<host>` with your public HTTPS host (for example
`<service>.onrender.com`). The token-gated URLs embed `APPLINK_CALLBACK_TOKEN`
because AppLink cannot add request headers.

| Purpose | Method + path | Auth |
|---|---|---|
| SMS delivery report | `POST https://<host>/api/v1/applink/sms/report?token=<APPLINK_CALLBACK_TOKEN>` | Token **and** allowlisted source IP |
| Inbound SMS (MO) | `POST https://<host>/api/v1/applink/sms/receive?token=<APPLINK_CALLBACK_TOKEN>` | Token **and** allowlisted source IP |
| USSD receive | `POST https://<host>/api/v1/applink/ussd/receive?token=<APPLINK_CALLBACK_TOKEN>` | Token **and** allowlisted source IP |
| CaaS charge notification | `POST https://<host>/api/v1/applink/caas/notify?token=<APPLINK_CALLBACK_TOKEN>` | Token **and** allowlisted source IP |
| Subscription Subscriber Notification | `POST https://<host>/api/v1/applink/webhooks/subscription` | `applicationId` + `password` **in the body**, plus optional source-IP allowlist |

Each callback also requires its flag/provisioning: inbound SMS needs
`APPLINK_INBOUND_ENABLED=true`; USSD needs `APPLINK_USSD_ENABLED=true`; CaaS
needs CaaS enabled. The subscription webhook is safe to register without an
extra flag.

## Outbound IPs versus callback source IPs

These are two different controls and are often confused:

- **Outbound / Allowed Host Address(es)** — the IP your backend uses when it
  **calls** AppLink. It authenticates your server. On Render, obtain the shared
  regional egress ranges from Render → Connect → Outbound, then ask AppLink to
  allowlist them (or use a static-egress plan if ranges cannot be allowlisted).
- **Callback source IPs (`APPLINK_CALLBACK_ALLOWED_IPS`)** — the IPs AppLink
  uses when it **calls you**. This is your ingress allowlist. Configure it to
  the AppLink-published source IPs, or to the peer of a trusted ingress you
  control. Do not put Render's outbound range here unless that is genuinely
  where callbacks originate (it normally is not).

[Official] that authentication is by application credentials **and** an
allowlisted outbound host. [Unverified] which exact source addresses AppLink
callbacks use; confirm by provisioning and by reading the rejected-callback
log, which prints the observed peer (never the token).

## Callback authentication

- **Token-gated callbacks** (SMS report, SMS receive, USSD, CaaS notify) call
  `callback_allowed()`: a `≥ 32`-char `APPLINK_CALLBACK_TOKEN` supplied as the
  `X-Applink-Callback-Token` header **or** `?token=`, a source IP inside
  `APPLINK_CALLBACK_ALLOWED_IPS` (empty means **no** IP is permitted here), and
  a constant-time token compare. Failure returns `403`. **[Implementation]**
- **Subscription webhook** uses a different contract: AppLink sends
  `applicationId` + `password` in the JSON body. The handler compares both in
  constant time against `APPLINK_APP_ID`/`APPLINK_PASSWORD` and optionally the
  source IP; if the IP list is empty it skips the IP check but still requires
  the body credentials. It always ACKs `S1000` and discards invalid payloads.
  **[Implementation]** This is sufficient **only if** `APPLINK_PASSWORD` is
  strong and kept secret; the source-IP allowlist is the strongest control and
  should be set once AppLink publishes its callback IPs.
- **No HMAC/signature** is documented. Do not fabricate one. **[Official]**
- If AppLink can send an agreed authenticated header directly, confirm it and
  allowlist the real callback IPs instead of relying on a query token.

### Token leakage through logs — residual risk

The application code never logs the token (rejections print only
`peer=`/`ip_permitted=`), and the subscription webhook never logs the body
password. **[Implementation]** However, **tokens passed as `?token=` appear in
standard HTTP access logs** — Uvicorn's default access log, reverse proxies and
hosting dashboards record the full request target. This is a real leak vector
and is **not** prevented by the application.

Mitigations (choose at least one before production):

1. Terminate TLS at a trusted ingress that strips the query token and injects
   `X-Applink-Callback-Token`, and configure that ingress not to log query
   strings (or to redact `token=`).
2. Run Uvicorn with `--no-access-log` when callback URLs must carry the token.
3. If AppLink can add a header, accept the header only and stop using
   `?token=` entirely.

Until one mitigation is recorded, treat callback tokens as potentially visible
in infrastructure logs and rotate them if a log is exposed.

## Supported event types and status codes

### SMS

- Send response: top-level `statusCode: "S1000"` means gateway **acceptance**,
  never delivery; `E####` is a rejection; anything else is `unknown`. Each
  entry in `destinationResponses[]` also carries its own `statusCode`.
  **[Official]** `S1000` semantics are documented; the exact error-code table
  is **[Official]** at `/docs/status-codes` but our adapter only interprets the
  `E` prefix. **[Implementation]**
- Delivery report `deliveryStatus`: `DELIVERED`, `EXPIRED`, `DELETED`,
  `UNDELIVERABLE`, `ACCEPTED`, `UNKNOWN`, `REJECTED`. Terminal statuses are not
  regressed by a late `ACCEPTED`. **[Official]** for the status names;
  **[Implementation]** for the non-regression rule.

### Subscription

- Outbound `status`: `REGISTERED`, `UNREGISTERED`. **[Official]**
- Frequency: `daily`, `weekly`, `monthly`, `yearly`. **[Official]**
- Inbound Subscriber Notification `status`: `INITIAL`, `REG_PENDING`, `TRIAL`,
  `REGISTERED`, `UNREGISTERED`, `TEMPORARY_BLOCKED`. **[Official]** for the
  state names; **[Implementation]** for accepting the set and ACKing/discarding
  anything else.

### USSD

- `ussdOperation`: `mo-init`, `mo-cont`, `mt-init`, `mt-cont`, `mt-fin`.
  **[Official]**
- Outbound replies use `mt-cont` (continue) or `mt-fin` (final), 160 ASCII
  chars, `encoding: "440"`. **[Official]** for fields; **[Implementation]** for
  the 160-char cap and the 180 s in-memory session TTL.

### CaaS

- `P1003` = OTP sent; `S1000` = paid; `E####` = rejected; anything else =
  `unknown`. **[Unverified/partial]** AppLink publishes no full CaaS status
  table, so only these prefixes are interpreted.
- Charge notification `statusCode`: `S1000` = success; `E…` = failure.
  **[Official]** for the samples; the full table is undocumented.

## Expected request and response payloads

Examples use placeholders only.

### SMS send (backend → AppLink `/sms/send`)

```json
{
  "version": "1.0",
  "applicationId": "<app-id>",
  "password": "<api-password>",
  "message": "silaiD request <REF>: Kameez, Round, Full, A-line.",
  "destinationAddresses": ["tel:+8801XXXXXXXXX"],
  "deliveryStatusRequest": "1",
  "encoding": "0"
}
```

Response (accepted):

```json
{
  "version": "1.0",
  "statusCode": "S1000",
  "requestId": "<gateway-request-id>",
  "destinationResponses": [
    { "address": "tel:+8801XXXXXXXXX", "messageId": "<gateway-message-id>", "statusCode": "S1000" }
  ]
}
```

The backend stores **both** `provider_request_id` and `provider_message_id`.

### SMS delivery report (AppLink → backend `/api/v1/applink/sms/report`)

```json
{ "destinationAddress": "tel:+8801XXXXXXXXX", "timeStamp": "20260101120000", "requestId": "<gateway-id>", "deliveryStatus": "DELIVERED" }
```

**Correlation [Implementation]:** the report's `requestId` is matched against
**either** stored id (top-level `requestId` or per-destination `messageId`),
because the documentation does not pin which one is echoed. The destination
must also match and exactly one record must be found; a report matching neither
stored id returns `409`. Confirm the exact echo field with AppLink during
provisioning.

### Inbound SMS (AppLink → backend `/api/v1/applink/sms/receive`)

```json
{ "version": "1.0", "applicationId": "<app-id>", "sourceAddress": "tel:+8801XXXXXXXXX", "message": "KEYWORD ACCEPT <REF>", "requestId": "<inbound-id>", "encoding": "0" }
```

### Subscription outbound report (backend → AppLink `/subscription/notify`)

```json
{ "version": "1.0", "applicationId": "<app-id>", "password": "<api-password>", "subscriberId": "tel:8801XXXXXXXXX", "frequency": "monthly", "status": "REGISTERED", "timeStamp": "20260101120000" }
```

`subscriberId` intentionally has **no leading `+`** after `tel:`
**[Official]** example form; fixed in commit `1123eed`.

### Subscription inbound webhook (AppLink → backend `/api/v1/applink/webhooks/subscription`)

```json
{ "timeStamp": "20260101120000", "version": "1.0", "applicationId": "<app-id>", "password": "<api-password>", "subscriberId": "<subscriber>", "frequency": "monthly", "status": "REGISTERED" }
```

The handler answers `{"statusCode":"S1000","statusDetail":"Success"}` for every
payload (including invalid ones) and persists valid ones out of band.

### USSD

Inbound (AppLink → backend `/api/v1/applink/ussd/receive`):

```json
{ "version": "1.0", "applicationId": "<app-id>", "message": "1", "requestId": "<id>", "sessionId": "<session>", "ussdOperation": "mo-cont", "sourceAddress": "tel:+8801XXXXXXXXX", "encoding": "440" }
```

Outbound (backend → AppLink `/ussd/send`):

```json
{ "version": "1.0", "applicationId": "<app-id>", "password": "<api-password>", "message": "1 #ABC123 Kameez (new)\n2 ...", "sessionId": "<session>", "ussdOperation": "mt-cont", "destinationAddress": "tel:+8801XXXXXXXXX", "encoding": "440" }
```

### CaaS

Local start/verify: `{phone, consent:true, amount:"<0.00>"}` then `{otp:"123456"}`.

Debit (backend → `/caas/direct/debit`):

```json
{ "applicationId": "<app-id>", "password": "<api-password>", "externalTrxId": "<numeric>", "amount": "<0.00>", "paymentInstrumentName": "Mobile Account", "subscriberId": "tel:8801XXXXXXXXX", "Currency": "BDT" }
```

Verify (backend → `/caas/otp/verify`):

```json
{ "applicationId": "<app-id>", "password": "<api-password>", "referenceNo": "<requestCorrelator>", "otp": "123456", "sourceAddress": "tel:8801XXXXXXXXX" }
```

Charge notification (AppLink → backend `/api/v1/applink/caas/notify`):

```json
{ "externalTrxId": "<numeric>", "statusCode": "S1000", "paidAmount": "<0.00>", "internalTrxId": "<id>", "statusDetail": "Success." }
```

**Correlation [Implementation]:** `externalTrxId` (deterministic per attempt)
uniquely maps the notice to one payment. If both the notice and the stored
debit carry an `internalTrxId`, they must match or the handler returns `409`;
`S1000` also requires `paidAmount` to equal the approved amount. Replays of the
same `(statusCode, paidAmount, internalTrxId)` are idempotent.

## Test number restrictions

- Every operator-approved test number is E.164 `+8801[3-9]\d{8}` and must be
  entered **with the leading `+`** in `APPLINK_ALLOWED_RECIPIENTS` and
  `APPLINK_CAAS_ALLOWED_PAYERS`. A bare `8801…` is silently dropped by the
  allowlist parser. **[Implementation]**
- Numbers must be consenting and whitelisted by AppLink in the portal as well;
  the local allowlist is not a substitute for operator approval.
- No broadcasts: exactly one recipient per SMS. **[Implementation]**
- Never use a real subscriber without explicit consent and cost approval.

## Safe activation

1. Leave every channel flag `false`. Confirm SMS-only provisioning, the
   approved sender, the outbound host IP, the whitelisted test number, tariff,
   charged party and any test allowance in writing.
2. Set `APPLINK_APP_ID`, `APPLINK_PASSWORD` privately; set
   `APPLINK_ALLOWED_RECIPIENTS` to the exact approved number(s).
3. Generate `APPLINK_CALLBACK_TOKEN` (≥ 32 chars), set
   `APPLINK_CALLBACK_ALLOWED_IPS` to AppLink's source IPs, register the
   callback URLs, and record the log-redaction mitigation you chose.
4. On Render set `APPLINK_TRUSTED_PROXY_HOPS=1`.
5. Record explicit approval of recipient, preview, message count, provider,
   destination, tariff and charged party. Only then set
   `APPLINK_SMS_ENABLED=true` and restart the backend.
6. Create a request, approve the preview, send **once**, and record gateway
   `requestId`/`messageId`, provider code, matched delivery receipt and the
   actual handset receipt **separately**.
7. Reconcile any `unknown` before another attempt; disable sending again after
   the approved test.
8. Enable USSD/CaaS/Unicode/subscription only after their own written approval;
   each has separate provisioning and billing implications.

## Troubleshooting

| Symptom | Likely cause | Check |
|---|---|---|
| `can_send:false`, reason about missing credentials | `APPLINK_APP_ID`/`APPLINK_PASSWORD`/`APPLINK_ALLOWED_RECIPIENTS` unset | `/api/v1/sms/status` reports only missing names, never values |
| Send returns `409` "recipient lacks operator approval" | Number missing from allowlist or not whitelisted | `+` prefix in `APPLINK_ALLOWED_RECIPIENTS`; portal whitelist |
| Every delivery/inbound callback returns `403` | Wrong/absent token, or empty `APPLINK_CALLBACK_ALLOWED_IPS` | Token header or `?token=`; set the IP/CIDR list |
| Callback `403` only behind a proxy | Trusted-hop setting wrong | Set `APPLINK_TRUSTED_PROXY_HOPS=1` on Render (0 local) |
| Subscription webhook accepted but no record | App id/password mismatch, disallowed status, or already recorded | Match `APPLINK_APP_ID`/`APPLINK_PASSWORD`; check state name and timestamp |
| CaaS `409` "Unknown charge reference" | `externalTrxId` not ours, or amount/internal id mismatch | Must equal the stored deterministic attempt id and amount |
| `unknown` status after a timeout | Ambiguous gateway outcome | Reconcile with AppLink; never auto-retry |
| Bangla request rejected `409` | `APPLINK_SMS_UNICODE` off or unsupported | Leave off until AppLink confirms Unicode |
| Callback works but tests hang | E2E against stale production build | The Playwright global setup detects a stale server/build id; rebuild and restart |

## Verification status

- All automated AppLink tests use mocked HTTP transports. **[Implementation]**
  No live SMS, OTP, subscription, charge or USSD has been sent from this
  repository.
- The exact delivery-report echo field, callback source IPs, CaaS status table,
  Unicode support and USSD session limits remain **[Unverified]** and are
  listed in `docs/APPLINK_INTEGRATION.md`.
- Keep functionality disabled until activation is explicitly authorized.
