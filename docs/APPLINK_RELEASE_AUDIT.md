# AppLink implementation and release audit

Date: 2026-12-13 (Asia/Dhaka). Scope: SMS, USSD, CaaS, Subscription; preserve the redesigned frontend and existing backend. No live transaction, push, deployment or portal edit was performed. This report distinguishes locally implemented behavior from live operator verification.

## Gaps found before changes

| Service | Audit finding |
|---|---|
| SMS | Real client, request consent, preview, allowlist, send claim, delivery callback and tailor ACCEPT/DECLINE/READY already existed. Customer status SMS was absent. Callback writes relied on process-local serialization. Sewing progress was absent. Enabling CaaS incorrectly made core SMS conditional on payment. |
| USSD | Real reply client and basic select/accept/decline/ready flow existed. Sessions were in memory, duplicate inputs could advance the menu, a different phone could replace a session, and only five open orders were reachable. No intermediate sewing state or completed-order status. |
| CaaS | Real debit/OTP client, payment persistence, frontend and callback existed for tailoring briefs. This did not implement premium AI products. The Render template included an unapproved default price. Exhausted OTPs could lead to another debit; callback internal-ID checking allowed omission even when an ID was known. |
| Subscription | Outbound status notifier and inbound mirror existed, with tests. No local preferences UI or verified account/subscriber binding. Any signed-in caller could report an arbitrary phone/status when reporting was enabled. Background persistence could lose an acknowledged callback; process-local locking did not prevent cross-worker write loss. |
| Deployment | Local main was nine commits ahead of origin/main. A teammate's redesign branch had an additional fitting-studio commit. Render uploads used ephemeral /tmp; Uvicorn access logs could capture query tokens. |

These gaps were reported in chat before implementation. No service was classified as complete merely because a webhook existed.

## Current implementation matrix

“Implemented” below means locally exercised code, not a live operator claim.

| Service | API client | Callback | Database persistence | Business logic | Frontend | Automated tests | Live AppLink verification |
|---|---|---|---|---|---|---|---|
| SMS | Implemented: single-recipient send | Implemented: inbound and delivery | Requests, send claims, receipts, normalized actions, customer-update attempts | Confirmed design/preview/consent, allowlists, duplicate prevention, tailor actions, explicit customer status updates | Preview/send/status plus customer-update approval/history | Mock gateway, real local DB, component checks | **Not completed** |
| USSD | Implemented: reply client | Implemented: authenticated input | Sessions, expiry, replay fingerprints and order changes in one transaction | Paged orders/status, accept/decline, sewing/ready, back/exit; subscriber binding | Phone menu; web order progress reflects actions | Menu, paging, replay, altered replay, wrong phone, expiry, privacy and progress | **Not completed** |
| CaaS | Implemented for existing brief debit/OTP flow | Implemented: authenticated correlation | Claims, attempts, OTP counters, paid/failed/unknown states | Explicit consent, configured price, payer allowlist, uncertain/exhausted-attempt blocking; **premium AI entitlement/fulfillment absent** | Legacy optional brief UI preserved behind extra flag; **premium AI purchase UI absent** | Mock debit/OTP, callback race, amount/internal-ID checks, duplicate/failure handling | **Not completed** |
| Subscription | Partial: outbound observed-status notifier; **no activation/cancellation or live subscriber-query client** | Implemented: authenticated status mirror | Preferences, verified binding, observed status and bounded events, notify claims | Consent/revocation, ownership and observed-state gate, idempotency and ordering; **operator activation/cancellation unavailable** | Local preferences and bound observed status; clear distinction from operator subscription | Auth, strict consent, replay/order, legacy phone records, preference isolation; browser persistence | **Not completed** |

## Local changes

- Customer status SMS is explicit, not automatic: review current phase, approve exact recipient/message, require allowlisting and a single database claim per order phase. Delivery callbacks support both tailor requests and customer updates.
- START adds sewing progress to SMS and USSD. Ready is terminal. SMS no longer depends on CaaS payment.
- USSD renders only short references and states, never customer measurements, photos, notes or free-form garment text. Requests have persistent subscriber binding and replay checks. Order and session changes commit together. Reply failures are not automatically resent.
- Legacy brief charging needs both APPLINK_CAAS_ENABLED and APPLINK_CAAS_BRIEF_ENABLED. Price defaults to blank. Random external charge IDs are persisted before debit; known internal IDs cannot be omitted/mismatched. Failed/exhausted or unknown initiated charges require reconciliation before further charging.
- Subscription reporting requires independent phone ownership evidence, matching operator observation and consent. Public APIs cannot create a binding or activate a subscription. Local opt-out does not claim to cancel an operator subscription. The private binding script is a maintenance tool, not a substitute for ownership verification.
- Subscription observations persist before valid-event acknowledgment, use conditional writes and bounded retries, preserve historical phone-key records, and prioritize unsubscription at equal timestamps. Credentials are neither stored with events nor logged.
- Render draft uses PostgreSQL and a persistent upload disk, all service flags false, no default tariff, one instance/worker, auto-deploy off and no Uvicorn access logging. The paid storage proposal has not been applied. Vercel uses npm ci and the existing asset/build workflow.

## Teammate reconciliation

Fetched origin. origin/main remained at 43f526a, already an ancestor of local main. origin/redesign-playful-fitting-room advanced to bf64d82. Integrated that branch locally without force operations or overwriting history.

Resolved three merge conflicts by retaining the teammate's new PhotoMeasurements fitting studio and typed canvas mocks. Preserved the existing profile photo estimator as PhotoMeasurementEstimates, including its consent, local-image lifecycle and measurement integration tests. Removed duplicate merged imports and updated E2E navigation assertions to the teammate's current labels. No unresolved conflict markers or index conflicts remain.

The local release merge is reviewable before any push. No remote branch was modified.

## Verification

| Check | Result |
|---|---|
| Backend suite | 110 passed at the full-suite checkpoint; subsequent legacy-key regression and final suite result recorded below |
| Frontend type checking | Passed |
| Frontend tests | 38 passed; 1 existing opt-in real-model scenario skipped |
| Production frontend build | Passed; asset SHA-256 checks passed |
| Browser E2E | 8 passed; 2 existing opt-in research/permissioned-data scenarios skipped |
| Render Blueprint | Passed validation against https://render.com/schema/render.yaml.json |
| Secrets | Gitleaks 8.30.1: no findings in all fetched Git history (28 commits) or the proposed source tree; scanner download checksum verified |
| Diff checks | No whitespace errors or unresolved merge entries |
| Docker image build / runtime | **Not verified:** Docker CLI exists but Docker Desktop Linux daemon is not running |
| Render/PostgreSQL deployment smoke | **Not run:** stop-before-deploy boundary |
| Vercel deployment smoke | **Not run:** stop-before-deploy boundary |
| Live SMS / USSD / subscription / CaaS | **Not run; unverified and disabled** |

Tests used an isolated SQLite database/uploads and mocked AppLink transports. Browser E2E used a fresh local production build on 127.0.0.1:3012 with an isolated backend on 127.0.0.1:8012, manual vision, disabled research try-on and no inherited AppLink settings. No private database was reset or seeded. Existing opt-in tests require a real local model/CUDA worker or permissioned saved try-on records; they were not represented as passed. PostgreSQL production behavior and container packaging still need staging verification. The test suite emits one existing Starlette/httpx deprecation warning.

Ignored evidence: tmp/applink-audit/secrets-history.json, secrets-working-tree.json, corresponding logs, render-schema.json; browser traces/results are in tmp/b3-playwright/test-results. No credentials or private application data belong in the committed report.

## Remaining provisioning and product gaps

1. Confirm actual Render/Vercel project URLs, deployment commit, plan/cost approval, database backup and upload migration. Docker daemon or CI image build is needed before claiming container verification.
2. Obtain approved AppLink application credentials, sender, inbound keyword/shortcode, USSD dial code, outbound host allowlisting, callback source ranges, test subscribers, tariff/charged party and quotas. None can be invented from source code.
3. Confirm callback proxy topology and hosting-level query-token redaction; verify gateway retries, delivery-report ID behavior, CaaS codes/settlement semantics, Unicode and masked subscriber addressing during provisioned testing.
4. Premium AI monetization remains optional and unavailable: define an approved product, price, entitlement and fulfillment flow before implementing/activating purchases. Existing brief billing is preserved but dormant.
5. Subscription activation/cancellation and independent phone verification remain unavailable. Local preferences and callback observations do not create an operator subscription. Cancellation of an existing paid subscription still requires the operator.
6. The MVP uses JSON records and order scans, one application worker, bounded event history and no production-wide retention/deletion policy. Broader account security and operational monitoring remain outside this focused integration audit.

## Approval request

Review this local candidate and [the complete deployment configuration](APPLINK_ENV_TEMPLATE.md), including the paid durable-storage proposal. Stop before pushing or deploying. Any approval to deploy the full backend/frontend must keep all AppLink flags false. Activating a service or sending/charging a live subscriber requires separate explicit authorization after provisioning.
