# AppLink release configuration — 2026-12-13

This is the current configuration reference for the release candidate. Deploying the backend installs all route handlers; it does not authorize or activate any telecom service. Code has been pushed, but no live SMS/subscription transaction has been verified. See [the service audit](APPLINK_RELEASE_AUDIT.md) for scope and verification.

## Complete Render environment

The root render.yaml prepares the entire Docker backend, PostgreSQL and durable uploads. It proposes a paid starter web service, basic-256mb database and a 1 GB disk for approval; no resources have been purchased or modified. Auto deploy is off. Keep one service instance and one Uvicorn worker: startup recovery assumes the previous worker has stopped.

| Variable | Release value | Source / notes |
|---|---|---|
| DATABASE_URL | Render PostgreSQL internal connection string | Blueprint fromDatabase; never commit the resolved credential |
| UPLOAD_DIR | /var/data/uploads | Persistent disk mounted at /var/data; preserve existing uploads before migration |
| VISION_PROVIDER | hosted | Complete API deployed; hosted AI is selected on this host |
| TRYON_RESEARCH_ENABLED | false | Research GPU worker remains unavailable |
| PYTHONUNBUFFERED | 1 | Logs |
| GROQ_API_KEY | blank until provisioned | First hosted AI key choice; fast `qwen/qwen3.8-27b` vision, private |
| XAI_API_KEY / GROK_API_KEY | blank until provisioned | Second hosted AI choice; `grok-4.7` via Responses API, private |
| GEMINI_API_KEY / VISION_API_KEY | blank until provisioned | Third hosted AI choice; `gemini-3.5-flash-lite`, private |
| OPENAI_API_KEY | blank until provisioned | Fourth hosted AI choice; `gpt-4o-mini`, private |
| VISION_REMOTE_MODEL | gemini-3.5-flash-lite | Applied only when the Gemini hosted provider is selected; ignored for Groq/xAI/OpenAI |
| CORS_ORIGINS | blank until Vercel URL confirmed | Comma-separated browser origins allowed to call the API directly |
| PORT | Render-provided | Do not override; Docker defaults to 8000 locally |
| APPLINK_BASE_URL | https://api.applink.com.bd | Server-only gateway destination |
| APPLINK_APP_ID | blank until provisioned | AppLink application ID; private Render setting |
| APPLINK_PASSWORD | blank until provisioned | AppLink API password; private Render secret |
| APPLINK_SENDER_ADDRESS | blank until approved | Approved sender alias or provisioned default |
| APPLINK_ALLOWED_RECIPIENTS | blank until approved | Exact consenting test numbers, comma-separated +8801… |
| APPLINK_SMS_ENABLED | false | Outbound tailor and customer status SMS |
| APPLINK_INBOUND_ENABLED | false | Tailor SMS actions |
| APPLINK_INBOUND_KEYWORD | blank | Operator-assigned keyword, never an invented shortcode |
| APPLINK_SMS_UNICODE | false | Requires separate confirmation of encoding/support |
| APPLINK_USSD_ENABLED | false | Tailor USSD receive/send |
| APPLINK_CAAS_ENABLED | false | All CaaS network requests |
| APPLINK_CAAS_BRIEF_ENABLED | false | Additional guard on preserved legacy brief payments; SMS never requires payment |
| APPLINK_CAAS_PRICE_BDT | blank | No approved price; no default charge |
| APPLINK_CAAS_ALLOWED_PAYERS | blank until approved | Exact consenting +8801… test payers |
| APPLINK_CAAS_INSTRUMENT | Mobile Account | Confirm against provisioning |
| APPLINK_SUBSCRIPTION_NOTIFY_ENABLED | false | Reporting observed subscription status; not activation |
| APPLINK_CALLBACK_TOKEN | blank until provisioned | Generate a random secret of at least 32 characters privately |
| APPLINK_CALLBACK_ALLOWED_IPS | blank until confirmed | AppLink callback source CIDRs, NOT Render egress |
| APPLINK_TRUSTED_PROXY_HOPS | 1 | Proposed Render ingress topology; verify source-IP extraction before activation |

Render asks for sync:false fields when applying a Blueprint. Blank/unset credentials are safe with all flags false. Never substitute fake working credentials or sample phone numbers. Existing service secrets must be entered/reviewed in the dashboard; Blueprint changes do not prove existing environment values are off.

Legacy APPLINK_APPLICATION_ID and APPLINK_SOURCE_ADDRESS are accepted only when the current names are unset. Remove conflicting legacy values after reviewing the existing service. No APPLINK value belongs in NEXT_PUBLIC_* or frontend environment variables.

VISION_REMOTE_URL, VISION_REMOTE_TOKEN and the local GPU settings are intentionally **unset**: VISION_LOCAL_URL, VISION_LOCAL_MODEL, VISION_MODEL_DIR, VISION_DEVICE, VISION_QUANTIZATION. Hosted AI picks the first available key in Groq → xAI/Grok → Gemini → OpenAI order and still requires the existing per-image sharing consent. The Blueprint's `VISION_REMOTE_MODEL=gemini-3.5-flash-lite` is applied only when Gemini is selected. Setting `VISION_PROVIDER=manual` disables AI while keeping the rest of the backend usable.

## Render service settings

- Repository: tayma-06/SilaiID; release branch/commit requires review before push.
- Dockerfile: ./Dockerfile; build context: repository root; region: singapore.
- Health check: /api/v1/health. PostgreSQL records persist all service state.
- Docker starts Uvicorn on 0.0.0.0:$PORT, one worker, with --no-access-log and --no-proxy-headers. The application itself evaluates the configured forwarded hop for callback IP checks.
- Migrate existing uploads to the persistent disk before switching UPLOAD_DIR. Take a database backup and an upload backup. Do not replace or reseed the existing database.
- Render's proxy/dashboard may still log query strings: verify platform log handling or use a trusted ingress that redacts tokens before callbacks are activated. App-level access logging is disabled.
- Free Render filesystems are not durable. The proposed paid disk avoids losing photos and generated previews on restart. Confirm the plan and cost in the dashboard at approval time. [Render disks](https://render.com/docs/disks), [Blueprint specification](https://render.com/docs/blueprint-spec).

## Vercel configuration

| Setting | Value |
|---|---|
| Root directory | frontend |
| Framework | Next.js |
| Install | npm ci |
| Build | npm run setup:beauty-assets && npm run build |
| Output directory | Framework default |
| NEXT_PUBLIC_API_URL | https://silaiid-api.onrender.com **only if this is the actual Render service URL** |
| API_URL | https://silaiid-api.onrender.com **only if this is the actual Render service URL** |

The browser calls `NEXT_PUBLIC_API_URL` directly, removing the Vercel serverless proxy hop; rebuild the frontend when it changes. `API_URL` is only the fallback for the local `/api/*` rewrite. Set the same hostname in the backend's `CORS_ORIGINS` along with the Vercel origin. Use a separate staging backend for preview deployments. Do not point test suites at production. [Next.js on Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs).

The service name suggests https://silaiid-api.onrender.com, but this audit has not authenticated to Render to confirm the actual hostname. All URLs below are ready to use only after replacing that host if necessary.

## Final AppLink portal values

| Portal field | Value to submit / confirm |
|---|---|
| Application name | silaiD |
| Description | AI-assisted fashion and tailoring workspace connecting customers and local tailors through web, SMS and an accessible USSD order menu. Optional premium AI payments and subscription notifications remain unactivated. |
| API capabilities requested | SMS, USSD, CaaS and Subscription can all be provisioned; keep activation off pending separate approvals |
| SMS sender | Operator-assigned sender alias/default; not yet supplied |
| MO keyword / shortcode | Operator-assigned keyword and receiving route; not yet supplied |
| USSD code | Operator-assigned dial string; not yet supplied |
| Allowed Host Addresses | Exact Render service egress ranges from Connect → Outbound; not AppLink destination IPs or frontend IPs |
| Test recipients / payers | Consenting operator-approved numbers, mirrored in local allowlists |
| Pricing / tariff / charged party | Not supplied. Do not use example prices or enable charging |
| Quota | Operator-approved small test quota; not yet supplied |

[Render outbound IP instructions](https://render.com/docs/outbound-ip-addresses). Application ID/password, egress CIDRs, callback CIDRs, sender, shortcode, dial code, test numbers and approved tariffs are provisioning outputs; they cannot honestly be finalized from repository code.

## Callback URLs

Use POST and HTTPS. Replace TOKEN with the actual secret privately, never in this document. Register callbacks directly against the backend, not the Vercel proxy.

| Callback | URL |
|---|---|
| SMS delivery report | https://silaiid-api.onrender.com/api/v1/applink/sms/report?token=TOKEN |
| Inbound SMS | https://silaiid-api.onrender.com/api/v1/applink/sms/receive?token=TOKEN |
| USSD receive | https://silaiid-api.onrender.com/api/v1/applink/ussd/receive?token=TOKEN |
| CaaS charge notification | https://silaiid-api.onrender.com/api/v1/applink/caas/notify?token=TOKEN |
| Subscriber Notification | https://silaiid-api.onrender.com/api/v1/applink/webhooks/subscription |

The first four require a constant-time token match AND source-IP allowlisting. X-Applink-Callback-Token is also accepted if the provisioned ingress can supply it. The subscription callback authenticates applicationId/password in its body and checks source IPs when configured. Invalid subscription notifications are acknowledged and discarded; valid events persist before success acknowledgment. Storage failures do not get a false success ACK.

Delivery and payment callbacks remain available to reconcile already-initiated operations even if outbound flags are turned off. Inbound order actions require APPLINK_INBOUND_ENABLED; USSD requires APPLINK_USSD_ENABLED. Subscription callbacks only mirror observations and cannot activate or charge.

## Service behavior and consent

SMS: customer approves a confirmed design summary, recipient and exact preview before one send attempt. Requests record gateway acceptance separately from delivery and tailor response. ACCEPT, DECLINE, START and READY plus the reference are supported for the assigned tailor. Customer status SMS requires a separate preview and consent for an allowlisted recipient; at most one attempt per order phase. There are no automatic broadcasts or status sends. Unknown outcomes need operator reconciliation.

USSD: authenticated subscriber sees paged references and states, chooses an order, accepts/declines, starts sewing, marks ready, goes back or exits. Three orders per page; 9 Next, 8 Previous, 0 Exit. Sessions expire after 180 seconds; receipts are retained until the next new-session cleanup after 24 hours past expiry. Phone binding, replay fingerprints and order changes persist atomically. A repeated request does not advance state or send another reply. If a reply is lost, redial; automated resend is intentionally disabled. No private measurements, photos or user-entered garment text appears.

CaaS: the existing brief debit/OTP implementation is preserved behind two flags and is optional. OTP values are never stored. Unknown and exhausted-OTP outcomes cannot initiate another debit. Callback correlation uses persisted random external transaction IDs, known internal IDs, approved amount and authenticated ingress. Premium AI product selection, fulfillment and entitlement enforcement are **not implemented**; premium_ai_available is false. No pricing is invented.

Subscription: local preference controls never activate or bill anything by themselves. The UI shows observed operator state only for an independently verified subscriber binding. The offline script backend/scripts/bind_applink_subscriber.py requires explicit DATABASE_URL, an existing account and verification evidence; it must not be used on a self-asserted number. It never calls AppLink. Masked subscriber identifiers need operator-approved account mapping before exposure. Outbound notify only reports the bound subscriber's observed state/frequency, with consent and preferences for REGISTERED. The separate lifecycle client calls /subscription/send (activate/cancel), /subscription/getSubscriberChargingInfo and /subscription/query-base. Activation and cancellation require the verified binding, explicit per-action consent, saved preferences, an approved subscriber and a unique idempotency key; full numbers never reach the browser. AppLink owns recurring charging. Flags may be left unset: credentials enable SMS, inbound replies, subscription reporting and subscription lifecycle automatically, while explicit true/false wins. CaaS and USSD still need their own flags.

## Contract references and remaining live verification

Reviewed official references: [SMS](https://dev.applink.com.bd/docs/sms), [USSD](https://dev.applink.com.bd/docs/ussd), [CaaS](https://dev.applink.com.bd/docs/caas), [Subscription](https://dev.applink.com.bd/docs/subscription).

Local tests use mock transports and real local database/UI paths. They do not establish live delivery, valid credentials, actual tariffs, USSD routing, callback source ranges, masked-number behavior, or settlement semantics. AppLink must confirm the delivery-report correlation ID, CaaS status/error semantics, Unicode support, proxy topology and session limits before activation. Keep all service flags false until provisioning and explicit transaction authorization exist.

## Approval boundary

Review the local merge, code, verification report, actual Render/Vercel targets and paid storage proposal. Only after approval: push the reviewed local release commit without force, deploy the whole backend with flags off, run non-transaction health checks, then deploy the frontend. Service activation and any live transaction require a separate explicit approval. No push or deployment is authorized by this document.
