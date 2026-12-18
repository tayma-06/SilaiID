# silaiD product scope

Scope locked by the product owner's instruction on 25 November 2026. This file is the authoritative product boundary; the implementation order is in [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md), and evidence/status is in [FEATURE_MATRIX.md](FEATURE_MATRIX.md). A prototype milestone does not redefine the full product. Earlier roadmap documents remain historical evidence and do not remove these requirements.

## Product and connected experience

**silaiD is a cross-platform AI fashion and beauty platform. SilaiID is its measurement and fitting identity.** The existing cream/sage aesthetic, Next.js website, FastAPI backend, private records, local Qwen integration and tailoring workflow are retained and extended progressively.

Target journey: **upload a dress → analyze → correct/approve → customize → try on → explore matching makeup → receive styling suggestions → save the look → send approved tailoring instructions**. Each stage must also work independently. Editing a design must not overwrite the historical design, measurements or generation that a saved look references.

## Required modules

1. **SilaiID measurement and fitting identity:** versioned, unit-aware, user-approved measurements and fit preferences; reusable across designs and looks, with feedback history. No invented measurements from photos.
2. **AI garment recognition:** real image inference, structured attributes, provenance, uncertainty, correction and explicit approval. Recognition does not establish fiber composition, hidden garment details or body measurements.
3. **Visual garment customization:** persistent design choices and responsive previews; distinguish schematic illustrations from edited garment pixels. A try-on input must correspond to the actual garment image/variant, not merely an SVG selection.
4. **Real clothing virtual try-on:** actual person-and-garment model inference; private inputs, progress, errors, cancellation, generated preview and deletion. Label every output **Visualization — not a fitting guarantee**. Never substitute a composited mock or existing image for model output.
5. **Makeup preview:** independently adjustable lips, blush and eyeshadow; image/camera alignment, reset and before/after. An overlay is a visualization, not proof of a purchased product's appearance or suitability.
6. **Korean-inspired seasonal color analysis:** guided lighting capture, digital draping, color-family exploration and explainable seasonal candidates with manual override. Korean-inspired describes the experience, not ethnicity inference; no season assignment based on skin darkness and no definitive scientific undertone claim.
7. **Foundation shade exploration:** lighting-aware swatch comparisons and user-controlled undertone/depth exploration; verified product/shade data where available. Do not imply color calibration, medical suitability or guaranteed shade matching from arbitrary photos.
8. **Glasses/accessory previews:** face-aligned glasses and appropriate ear/neck accessory anchors; scaling, occlusion, controls and deletion. Do not claim a dimensional fit from an uncalibrated photo.
9. **Digital wardrobe:** private clothing photos, corrected categories/colors, occasions, favorites, filtering and real saved outfits. Saved tailoring designs are not yet a wardrobe inventory.
10. **Personalized LLM fashion stylist:** actual LLM responses grounded in consented preferences, real wardrobe/catalogue IDs and occasion constraints. Explain uncertainty; never invent owned items, prices or products. The existing Qwen garment extractor is not an implemented stylist.
11. **Occasion-based outfit planning:** constraints, actual wardrobe/product selections, save/revise outfit plans and optional calendar use with consent. Weather/calendar integrations are optional inputs, not fabricated data.
12. **Tailoring briefs/fitting feedback:** approved immutable design/measurement snapshots, downloadable PDFs and subsequent structured fit feedback. Connected sharing must reference an approved version.
13. **Shop/product discovery:** real sourced product records, provenance, availability/price freshness and clear outbound retailer links. No invented listings, stock, offers or endorsements. Checkout/payment is a separate scope decision.
14. **Real Applink SMS and approved OTP:** consented, approved tailoring requests; gateway acceptance, delivery and optional tailor replies separately persisted. OTP interfaces do not authorize subscription activation or billing. Actual sending, charges and private external transfers require the owner's explicit approval.
15. **Next.js website and Expo mobile application:** one connected product backed by shared authenticated APIs; mobile-appropriate navigation, camera/gallery, secure session storage and private media handling. A responsive website does not count as an Expo Android/iOS application.

## Shared product model (target, not an existing schema)

A future **Look** references approved design/measurement versions, wardrobe items, try-on generation, makeup/accessory settings, palette preferences and grounded stylist/occasion plans. A **MediaAsset** carries ownership, permitted purpose, source/license or consent, storage key and deletion state. A reusable **InferenceJob** records provider/model/version, inputs, seed/options, status, progress, output provenance, errors and cancellation. No face identification is required.

Current storage is the existing SQLModel `record` table with owner-scoped JSON. Proposed typed entities and migrations must preserve old records, rehearsed backups and rollback. No migration is authorized merely by documenting the target model.

## Evidence and acceptance policy

Only these feature states are used:

- **IMPLEMENTED:** the specified capability has real persisted behavior and relevant acceptance evidence; inference-dependent claims require real inference. State the tested platform and limits.
- **PARTIAL:** a usable subset exists, but the complete module journey/platform/acceptance requirements remain incomplete.
- **NOT_STARTED:** no working implementation of the module journey exists. Naming a future API or drawing a placeholder does not change this state.
- **BLOCKED:** progress on the required live behavior depends on a specific missing runtime, license, permission, provisioning or infrastructure condition. Document the precise condition and what would unblock it.

Mock tests are useful contract evidence and must be labeled separately from live provider, GPU and handset tests. A script that cannot load weights is not model execution. A native mobile build, browser screenshot review, held-out evaluation and commercial license clearance are separate evidence boundaries.

## Delivery constraints

Preserve existing data, API behavior, measurement/design versions, PDFs, auth and working Qwen/Vulkan configuration. Do not redesign the site or implement all modules in parallel. Prioritize one independently reviewable vertical slice at a time. New studios appear in navigation only when their supported behavior exists.

No paid GPU, actual SMS, billable OTP/subscription, external private-photo inference, deployment or repository push without explicit approval. Commit locally as Tayma only, with no AI co-author trailer. Keep model binaries, private media, secrets and user databases out of Git. Use permissioned samples and local runtimes for experiments.

The completed engineering sequence was **isolated FASHN VTON v1.5 evaluation** followed by the gated loopback B3 website slice and the B4 linked-record styling board. Customized-design try-on remains gated on a real garment-pixel editing pipeline; if inference is blocked, keep the POC isolated and report it rather than adding a working-looking placeholder.

Changes to these 15 requirements, their meaning, or the preservation/approval constraints need an explicit product-owner decision recorded here. Implementation findings can change statuses and sequencing with evidence; they cannot silently remove required modules.
# Blueprint and UX specification reconciliation — 2026-11-26

The supplied [Product Blueprint](PRODUCT_BLUEPRINT.md) and [20-screen UX specification](UX_SPECIFICATION.md) are preserved verbatim as source requirements. Their historical implementation table is not a current verification report. The original fifteen required modules below remain in scope; the blueprint additionally makes a measurement-informed fit avatar explicit. Its present 2D implementation is PARTIAL, with estimated proportions and no fit prediction or 3D reconstruction.

Release A established approved measurement versions, real reviewed garment recognition, existing visual editor, saved approximate avatar, construction decisions, and versioned tailoring exports. Applink remains blocked on provisioning and explicit live-send approval. Release B has added loopback-research photo try-on, B1/B2 beauty/color slices and the B4 complete-look board; Android/Expo remains unstarted. Release C adds deeper rendering, wardrobe/stylist/discovery and iOS verification. None of these releases is declared complete.

Keep original inspiration, confirmed attributes, vector design preview, measurement-informed avatar and generated photo try-on distinct. Construction text that the renderer cannot depict remains visible in the specification. Body measurements and preferred finished garment dimensions are separate; missing ease, seam allowance and fabric quantities must never be guessed.

Current B3 continuation evidence: local FASHN CUDA inference is integrated into the loopback research website with actual browser verification; its output still has visible artifacts and its parser has a noncommercial license restriction. Original garment try-on is supported; customized-design pixels are unavailable. Existing B1 Beauty Studio and B2 Personal Color Studio are preserved. B4 Complete My Look is a verified owner-scoped styling board that links those existing records and a genuine reused B3 result; it is not a generated full-body beauty renderer, and it has no anchored accessory assets. Wardrobe, grounded LLM stylist, Expo and public deployment are not claimed. See [B3 evidence and remaining limits](../ai/B3_TRYON.md) and [B4 evidence](../ai/B4_COMPLETE_MY_LOOK.md).

