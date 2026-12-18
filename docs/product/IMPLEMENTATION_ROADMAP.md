# silaiD implementation roadmap

Authority: [locked scope](PRODUCT_SCOPE.md). Current evidence: [feature matrix](FEATURE_MATRIX.md). All 15 modules remain required. Sequence is deliberate; this is not authorization to build all of them simultaneously or to enable paid/external operations.

## Preservation baseline

Local commits `3a3bc7c` (working Qwen/GPU evaluation) and `336bd20` (guarded Applink integration) are Tayma-authored. Preserve the existing aesthetic, source, SQLite/uploads, approved snapshots, historical PDFs and llama.cpp/Vulkan1 configuration. No model re-downloads or dependency changes in the working backend environment merely to experiment with a different model.

Before a functional slice, record relevant baseline checks and backing data paths. Tests use isolated databases. Use a separate environment/model directory for heavy experiments; no destructive migration. Keep credentials/private images/weights and generated personal previews out of Git. Commit locally as Tayma, no co-author; do not push without explicit authorization.

## 0. Scope and audit — current documentation slice

Deliver the scope, matrix and this ordered plan. Inventory current routes, views, storage kinds, tests and real execution reports. Mark proposed APIs/entities as proposals. Review all module statuses after each vertical slice with evidence, not visual placeholders.

Exit: all 15 modules have journey, screens, APIs, entities, AI/CV, platform requirements, status, dependencies and acceptance tests. This documents requirements without pretending they are implemented.

## 1. Isolated real virtual try-on proof of concept — immediate engineering priority

1. Pin official FASHN VTON v1.5 source/model revisions; inspect model, DWPose/YOLOX/parser licenses and dependency/runtime requirements.
2. Diagnose the existing RTX 5050 (~8GB total) and CUDA/PyTorch availability. Official model documentation says about 8GB for inference; this is a tight feasibility experiment, not a guaranteed fit. Record actual failure rather than predicting OOM as fact.
3. Choose explicitly permitted person/garment inputs and record permissions/hashes. No private-user image is sent externally. No paid GPU route is selected without approval.
4. Implement a local isolated process/provider harness with progress/state, real output preview only after success, errors, cancellation and deletion. Keep it outside the running web application and user database while unverified.
5. Load actual weights and run one pair. Record model/source revision, device, dependencies, inputs, seed, settings, load/inference duration, peak resources, generated image and errors. Inspect the actual result visually for gross failures; clearly label visualization/no fitting guarantee.
6. Validate lifecycle: cancellation terminates the worker and prevents late result publication; deletion purges copied inputs, result and partial outputs; repeated status/cancel/delete is predictable; no fake success on missing dependencies or process failure.

Exit gate for product integration: a successful actual model run on a permissioned pair, visual result inspection and passing lifecycle/privacy/regression tests. A blocked harness or mock test does not pass this gate. If local execution fails, retain diagnostic evidence and exact recovery commands; report hardware/runtime/license/permission blockers precisely. Remote routing needs destination-specific photo consent and any cost approval.

## 2. Gated Design Studio try-on slice

Only after step 1 passes, add a private TryOnProvider API worker, bounded job admission, owner checks and explicit media consent/deletion. Extend existing Design Studio minimally with person/garment inputs, supported category, job progress, errors, cancellation, generated preview and delete. Do not add placeholders before this gate.

Store exact input asset/variant hashes, approved design version and model/options. The current SVG customizer does not create a photo of a changed neckline: either render a validated real garment variant or disclose that the source garment image, not customized pixels, was tried on. Never silently equate those inputs. No physical fit/measurement accuracy claim.

Exit: real end-to-end upload → generation → preview → cancellation/deletion behavior, owner-isolation and restart tests; unchanged authentication, Qwen review, measurements, saved designs, PDFs and Applink guards. Add Look/MediaAsset references only through reviewed, non-destructive persistence changes.

## 3. Cross-platform foundation and connected look

Create an Expo application and shared typed API/domain definitions after the isolated try-on slice is settled. Keep Next.js working. Establish real Android/iOS launch evidence separately, secure token storage, camera/gallery permissions, media cache cleanup and backend addressing. Add a versioned Look that references existing designs, approved measurement snapshots and real generation assets; preserve historical records.

Exit: actual cross-platform login, measurement approval, design upload/review/save, job status/delete and PDF export; shared schema tests plus device evidence. Do not call the responsive website a mobile app.

## 4. Beauty and personal color, one feature slice at a time

B1 capture/lighting/face-region infrastructure, lipstick, blush and eyeshadow overlays, and B2 manual seasonal palettes/draping are preserved as working responsive-web slices. Glasses/accessories, foundation exploration, broader device acceptance and Expo are still separate evaluated slices. Choose licensed models/assets and prove each renderer on permissioned diverse images. Preserve user control, before/after/reset, no-face errors and deletion.

Seasonal candidates remain exploratory and user-correctable. Foundation comparisons require lighting/display caveats and verified shade data when naming products. Do not infer ethnicity or make darkness-based season assignments. B4 links approved B1/B2 records into saved styling boards; no simultaneous half-built studios.

## 5. Wardrobe, manual outfits and occasion plans

Implement private wardrobe CRUD and corrected metadata first, reuse actual garment recognition where appropriate, then real outfit composition and occasion constraints. Every saved outfit references real owned/catalogue IDs; design drafts alone are not wardrobe inventory. Add per-item media deletion, filters/favorites and cross-platform reload tests.

Exit: owned-item inventory and manually editable occasion plans work before LLM-generated recommendations are introduced.

## 6. Grounded LLM stylist and verified discovery

Evaluate an appropriately licensed actual LLM provider. Start with retrieval over consented preferences and real wardrobe items; validate every recommendation reference. Extend to real product discovery only after licensed feeds, source/price freshness and disclosure exist. Do not fabricate catalogue entries, prices, stock or weather.

Exit: real evaluated recommendations respect occasion/coverage/budget constraints, explain tradeoffs and uncertainty, and can be saved to the same Look. Add product links with traceable sources; checkout is a separate decision.

## External dependency track: Applink live verification

Existing code remains guarded. The owner has an account; application provisioning is pending. Allowed Host Address(es) is the sending backend's public egress IP, not a requirement to buy a domain. Obtain application credentials, SMS capability, sender, consenting test recipient, confirmed tariff/charged party, and protected HTTPS callback provisioning. See [setup guide](../applink/APPLINK_SETUP.md).

After explicit approval of a concrete message/recipient/cost, run one real transaction and record gateway acceptance, handset receipt and correlated delivery separately; add optional tailor reply only if provisioned. No current mock result is live evidence. Keep subscription-linked OTP disabled until separately approved. This dependency can be resolved administratively while engineering focuses on try-on; it does not authorize parallel product-module construction.

## Production exit across all modules

Rehearse relational migrations/backups before replacing JSON envelopes; add production rate limits/session protections, retention/export/deletion, private object storage and workers/observability. Verify third-party/model/data licenses and obtain Qwen commercial-use clearance or a replacement. Document actual platform/provider acceptance, accessibility, measured latency/memory and dataset limitations. Deployment and any billable infrastructure require explicit approval.

Maintain a release evidence table with commit, platform, test results, actual model/handset runs and open blockers. No unsupported feature may be promoted to IMPLEMENTED based only on code presence, UI appearance or a test double.

## B3 continuation update

B1 and B2 are existing working implementations and were preserved. The B3 local research website slice is now integrated and actually browser-tested; see [B3_TRYON.md](../ai/B3_TRYON.md). This supersedes the earlier isolated-only status. Original garment inputs are supported; customized-design pixels remain unavailable. Keep commercial licensing, image fidelity, full-body evaluation and durable worker recovery as explicit gates. Applink still requires approved provisioning/live transaction.

## B4 continuation update

B4 Complete My Look is implemented and browser-verified as an owner-scoped styling board over existing B1/B2/B3/design records, not as a new renderer or inference pipeline. See [B4_COMPLETE_MY_LOOK.md](../ai/B4_COMPLETE_MY_LOOK.md) for the workflow, contracts, tests, screenshots and limits. The opt-in Playwright acceptance used a genuine reused B3 result, ran no `/analyze` or `/start` request, saved/reopened/duplicated/deleted a board, verified four source handoffs, checked mobile no-overflow behavior, and confirmed a deleted linked preview becomes visibly unavailable. Backend, frontend unit, TypeScript and production build checks passed. Anchored accessories, generated full-body beauty composite, native Expo, wardrobe, stylist and catalogue remain out of scope for this slice.

# Blueprint release alignment — 2026-11-26

Follow the supplied [blueprint](PRODUCT_BLUEPRINT.md) and [UX specification](UX_SPECIFICATION.md) progressively. Current Release A work adds unit-safe measurement editing, construction decisions and separate finished dimensions, a saved approximate 2D avatar, session-tab draft recovery, and a useful two-page versioned tailoring specification with authenticated preview. Preserve the existing aesthetic and actual Qwen implementation.

The isolated FASHN experiment now has genuine local CUDA evidence: 14.781 s load, 47.531 s inference, 20 steps, RTX 5050 Laptop, torch 2.11.0+cu128. It is not integrated: observed garment/background and sleeve artifacts require further evaluation, and the human parser's noncommercial restrictions prevent declaring the complete stack commercially deployable. See [experiment report](../../experiments/tryon/README.md). One output is not a quality evaluation.

Next gates: finish Release A browser/device acceptance and obtain an approved live Applink transaction; evaluate additional permissioned try-on pairs and licensing before commercial product integration. Release B has landed loopback try-on, B1/B2 beauty/color, and the B4 complete-look board; Android/Expo remains unstarted. Release C wardrobe/stylist/discovery and iOS remain planned. Do not open all modules simultaneously or present placeholders as implemented.

