# AppLink integration: architecture and verification

Audit snapshot: **2026-12-13**. See [service-by-service evidence](APPLINK_RELEASE_AUDIT.md) and [the complete environment/portal reference](APPLINK_ENV_TEMPLATE.md). The backend and frontend are now deployed, but no live AppLink delivery or billing transaction is claimed; the audit's deployment statements describe its own date.

## SMS

The API client in backend/app/applink.py sends one approved recipient and requests delivery reports. Gateway acceptance is separate from delivery. Customer-to-tailor requests require a confirmed design version, sharing consent, an exact preview approval, enablement, credentials and the recipient allowlist. Database claims prevent repeated sends of the same request. Unknown outcomes are not retried.

Protected callbacks correlate delivery IDs and destination, or authenticate the assigned tailor's SMS action. ACCEPT, DECLINE, START and READY operate on the order reference. Callback writes use conditional database updates. Customer status SMS has its own preview/consent and one-attempt-per-phase claim. No automatic broadcasts or unsolicited progress messages are scheduled.

Only the approved summary and reference go to the tailor. Customer updates contain the reference and phase. Measurements, photographs, notes, names and access links are excluded. Full tailoring briefs remain in the existing authenticated PDF flow.

The legacy /designs/{id}/share route still records a clearly labeled simulation; changing AppLink flags does not make that route send SMS.

## USSD

The callback and reply client are both implemented. backend/app/ussd.py persists sessions and request fingerprints in the existing record table. Session and order updates commit in one transaction before replying. Subscribers cannot reuse another phone's session, continue after expiry, or advance the menu twice with the same request ID. Reused IDs with changed content are rejected.

The menu shows references and status, three orders per page. It supports acceptance, decline, sewing, ready, back, exit and completed-order status. No free-form design field is rendered. Replies stay within the application's 160-character ASCII limit. Sessions expire after 180 seconds; expired replay records are cleaned on later session initialization after a 24-hour retention interval. Replies are attempted once; a lost reply requires redialing.

Live dial code, callback routing, allowed source addresses, masked-number behavior and gateway limits remain unverified.

## CaaS

The existing mobile-balance debit and OTP confirmation client, callback, database payment state and optional brief UI are retained. Both APPLINK_CAAS_ENABLED and APPLINK_CAAS_BRIEF_ENABLED must be enabled to start a legacy brief payment. SMS never requires CaaS payment. No price is supplied by default.

Amounts must match configured approval, payer numbers must be allowlisted, and charging consent is explicit. Random external transaction IDs are persisted before the gateway call. Known internal IDs and successful paid amounts must match callbacks. Ambiguous transactions and exhausted OTP attempts cannot start another debit. OTP values and raw credential-bearing gateway payloads are not stored.

Premium AI purchases, pricing, fulfillment and entitlements are **not implemented**. The status response says premium_ai_available:false. This is an optional unprovisioned product gap, not a completed integration simply because a callback exists.

## Subscription

The outbound notifier only reports an existing observed status; it does not call /subscription/send. It requires a verified owner/subscriber binding, matching operator-observed status/frequency and explicit consent. REGISTERED reporting also requires approved local notification preferences. An arbitrary signed-in user cannot report a different phone's state.

The inbound Subscriber Notification callback compares applicationId/password, optionally restricts source IPs, normalizes phone representations, deduplicates its bounded event history and prevents older observations from regressing current state. Equal-time unsubscription takes precedence. Valid observations persist before success acknowledgment. Database conflicts retry locally; persistent failures return an error instead of acknowledging lost data. Invalid callbacks are acknowledged and discarded without logging their secrets.

The profile UI saves local fashion/tailoring preferences and revocation, with an observed operator status only for a verified binding. No public endpoint can create a binding; a private maintenance script applies independently verified ownership evidence.

The lifecycle client covers the whole operator subscription flow: `/subscription/send` with action `1` for activation and `0` for unsubscription, `/subscription/getSubscriberChargingInfo` for the current state and last charge, and `/subscription/query-base` for subscriber count. AppLink performs recurring charging after activation; the application never runs its own billing loop. Activate and cancel require a verified binding, explicit consent, saved notification preferences for activation, an active state for cancellation, an approved subscriber and a unique idempotency key. One attempt is claimed in the database before the single POST; unknown outcomes are never retried automatically. Full phone numbers stay server-side and are never exposed in the profile view. Masked subscriber mapping and premium membership entitlements remain unprovisioned.

## Deployment and known limits

Use a single worker/instance. Startup recovery turns interrupted send/charge claims into unknown rather than retrying. PostgreSQL persists records; uploaded images require the proposed persistent Render disk. The full route set is deployable with hosted vision when a `GROQ_API_KEY`, `XAI_API_KEY`/`GROK_API_KEY`, `GEMINI_API_KEY` or `OPENAI_API_KEY` is configured (or with manual vision) and all telecom flags off. Research GPU features need separate infrastructure.

Callbacks require verified ingress; there is no invented HMAC contract. Token-based callbacks need both the configured shared token and the source-IP allowlist. The subscription webhook uses body credentials and the configured optional IP restriction. App access logging is disabled; hosting-level query-string redaction still needs confirmation. Delivery or payment callbacks may reconcile prior operations while outbound flags are off.

This MVP still uses generic JSON records and scans order records for some correlations. Dedicated indexes/tables, retention/deletion policy, stronger account controls and operational monitoring are follow-up production work. Tests establish local behavior, not operator provisioning or successful live delivery.

Official contracts: [SMS](https://dev.applink.com.bd/docs/sms), [USSD](https://dev.applink.com.bd/docs/ussd), [CaaS](https://dev.applink.com.bd/docs/caas), [Subscription](https://dev.applink.com.bd/docs/subscription). The current [configuration reference](APPLINK_ENV_TEMPLATE.md) records remaining contract uncertainties and all callback URLs.
