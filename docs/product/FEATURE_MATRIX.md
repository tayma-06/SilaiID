# silaiD feature matrix

Repository audit: 25 November 2026; B3/B4 continuation update: 26 November 2026. Baseline commit `336bd20`, latest local commit `3f55b5b`, with preserved uncommitted B1/B2/B3/B4 work in the working tree. Entire tracked source/config/test/document inventory reviewed; generated dependencies, private SQLite/uploads and downloaded model binaries are runtime artifacts, not additional product modules. Status is for the full required module, including cross-platform scope. An implemented web subset can coexist with a PARTIAL overall module.

## Audited implementation

`frontend/app/page.tsx` is one Next.js route with workspace, designs, studio, profile and fit-history views. Existing components provide schematic SVG garments, reviewed Qwen suggestions, guarded tailoring requests, B1 on-device landmark makeup rendering, B2 manual personal-color draping, B3 local research try-on, and B4 linked-record styling boards. There is no Expo project, React Native dependency, closet, stylist prompt/API, occasion planner, catalogue feed or anchored accessory renderer. B3 is loopback research only and B4 is not a generated full-body beauty composite.

`backend/app/main.py` provides authentication, sessions, six-field versioned measurements, private normalized images, design snapshots, PDF generation, feedback and legacy SMS simulation. `vision.py`/`vision_api.py` provide actual local Qwen and persisted jobs/reviews. `applink.py`/`tailoring_api.py` implement guarded real SMS contracts and disabled OTP interfaces; live SMS has not run. `backend/scripts` contains runtime/download/diagnostic/evaluation tooling. `data/evaluation` retains real Qwen evidence and ten-image labels/predictions. `data/annotations.csv`, `permissions.csv` and `taxonomy.json` are templates, not training evidence. `compose.yaml` is optional PostgreSQL, not a tested production migration.

The existing `record(id,owner,kind,payload)` table contains user/session/measurement/inspiration/design/feedback/notification/ai_job/analysis_review/tailoring_request/beauty_photo/beauty_look/tryon_photo/tryon_job/complete_look envelopes. Confirmed design versions embed measurement snapshots; `ColorPreference` is an additive table. No dedicated wardrobe, catalogue, anchored accessory or grounded stylist entities exist. Future wardrobe/stylist/occasion/catalogue API and entity names below are **proposals**, not claims of implemented routes/tables.

Latest verified evidence: `backend/.venv/Scripts/python -m pytest backend/tests experiments/tryon/test_lifecycle.py -q` = `55 passed, 1 warning`; `npm test` = `19 passed | 1 skipped`; TypeScript and production build passed; opt-in B4 Playwright acceptance = `1 passed`. The B4 browser run captured desktop/mobile screenshots and reported no page errors, external requests or inference requests. Human visual inspection and native mobile execution were not performed. Historical baseline evidence remains 27 backend tests, 3 mocked SMS component tests and 1 real React/jsdom → API → Qwen → PDF test. See [AI report](../ai/REAL_INFERENCE_REPORT.md), [SMS report](../applink/APPLINK_INTEGRATION.md), [SMS evidence](../applink/applink-verification.json), [B3 evidence](../ai/B3_TRYON.md) and [B4 evidence](../ai/B4_COMPLETE_MY_LOOK.md).

| # | Module | Status | Evidence / missing boundary |
|---|---|---|---|
| 1 | SilaiID identity | PARTIAL | Real web measurements/snapshots; full identity and Expo absent |
| 2 | AI garment recognition | PARTIAL | Real Qwen GPU inference/review; limited accuracy, license and mobile gaps |
| 3 | Visual customization | PARTIAL | Saved choices + responsive SVG; no garment-pixel edit pipeline |
| 4 | Real virtual try-on | PARTIAL | B3 website integration verified with real local CUDA, consent, comparison, save/reopen/download/cancel/delete; customized garment pixels, quality, commercial licensing and native mobile remain blocked |
| 5 | Lips/blush/eyeshadow | PARTIAL | Existing B1 web landmark-based overlays and private saved looks preserved; wider image/device acceptance and native mobile remain |
| 6 | Seasonal colors | PARTIAL | Existing B2 real palette/drape renderer and persisted preferences preserved; face-aligned visual acceptance remains unresolved; no automatic undertone classification claimed |
| 7 | Foundation exploration | NOT_STARTED | No calibrated workflow or verified shade catalogue |
| 8 | Glasses/accessories | NOT_STARTED | No anchored overlays or assets |
| 9 | Digital wardrobe | NOT_STARTED | Design library does not provide clothing inventory |
| 10 | LLM stylist | NOT_STARTED | Garment extraction is not grounded styling |
| 11 | Occasion planning | NOT_STARTED | No plan model or outfit planning workflow |
| 12 | Briefs/feedback | PARTIAL | Real web versioned PDF and feedback; full connected/mobile journey incomplete |
| 13 | Shop/discovery | NOT_STARTED | No sourced product feed, prices or stock |
| 14 | Applink SMS/approved OTP | BLOCKED | Adapter/tests exist; live provisioning, credentials, ingress and cost approval absent |
| 15 | Website + Expo | PARTIAL | Working Next/FastAPI; no Expo application |
| B4 | Complete My Look styling board | PARTIAL | Owner-scoped snapshots, handoffs, CRUD, duplicate and private linked media verified; accessory colors only, no renderer or generated full-body composite |

## 1. SilaiID measurement and fitting identity — PARTIAL

| Dimension | Required and current behavior |
|---|---|
| User journey | Register → enter units/measurements/fit → approve → save version → reuse → add fitting history. Current web subset works. |
| Screens | Existing My SilaiID/profile, design review, fit history; future shared identity and detailed measurement guidance. |
| APIs | Existing `/auth/{register,login}`, `/session/logout`, GET/POST `/profiles`; future profile guidance/preferences endpoints. |
| Entities | Existing user/session/measurement and embedded confirmed measurement snapshots; future identity/preferences/media consent. |
| AI/CV | No AI required for manual measurements; photo-derived dimensions are not implemented or assumed. |
| Platforms | Web exists; Expo form, unit conversion and secure session synchronization absent. |
| Dependencies/blockers | Expanded measurement vocabulary, shared types, accessibility and mobile work; no destructive schema replacement. |
| Acceptance | Unit conversion boundaries; explicit approval; ownership; immutable historical versions; edits don't mutate saved briefs; real device form/session tests. |

## 2. AI garment recognition — PARTIAL

| Dimension | Required and current behavior |
|---|---|
| User journey | Upload → explicitly analyze → inspect uncertainty → correct/approve → apply to design. Actual web Qwen workflow exists. |
| Screens | Existing Design Studio upload, VisionAnalysis review, errors/manual editor. Expo upload/review absent. |
| APIs | Existing GET `/vision/status`, POST `/inspirations/{id}/analyze`, GET `/vision/jobs/{id}`, GET latest analysis, POST approved review. |
| Entities | Existing inspiration, ai_job, immutable analysis_review and design review reference. |
| AI/CV | Qwen2.5-VL-3B GGUF Q4_K_M, matching Q8 projector, llama.cpp b12719/Vulkan1; alternate PyTorch adapter unverified. |
| Platforms | Shared API supports future clients; only web tested. Server-side GPU required, not assumed on mobile. |
| Dependencies/blockers | Ten-image exact accuracy: category 50%, neckline 30%, sleeves 40%, silhouette 50%; stronger independent evaluation and upstream Qwen commercial-use permission needed. |
| Acceptance | Real weights + actual image output/provenance; valid JSON; uncertainty; failed/manual paths; remote destination consent; immutable correction; mobile capture; independently labeled benchmark. |

## 3. Visual garment customization — PARTIAL

| Dimension | Required and current behavior |
|---|---|
| User journey | Apply approved attributes → change neckline/sleeves/silhouette/color/pattern → preview → save version. Current SVG responds to a subset. |
| Screens | Existing studio/editor, design collection and review; future real garment variant preview/export. |
| APIs | Existing POST/PATCH `/designs`, GET `/designs`, POST confirmation. Future variant-render job endpoints. |
| Entities | Existing design/version/analysis_review; future GarmentVariant and render MediaAsset. |
| AI/CV | Current handcrafted SVG, not generative image editing or physical simulation. Real image-edit/variant technology must be evaluated separately. |
| Platforms | Preserve web controls; future Expo controls/rendering must produce the same serialized choices. |
| Dependencies/blockers | Need an actual image matching the customized variant before claiming that variant was tried on. Sleeve-style/decoration selection is not full pixel rendering. |
| Acceptance | Every supported control persists and reflects honestly in preview; saved version restores choices; no claim of photorealism; try-on provenance identifies exact garment asset and variant. |

## 4. Real clothing virtual try-on — PARTIAL (November 26 update)

| Dimension | Required and current behavior |
|---|---|
| User journey | Saved source garment → private person photo → preview/approve exact hashes → actual local generation → progress/compare → save/reopen/download/delete. B3 research website works; see B3_TRYON.md for evidence and restrictions. |
| Screens | First an isolated experiment console/preview; Design Studio panel only after successful real inference; then matching Expo screen. |
| APIs | Implemented `/try-on/status`, `/try-on/garments`, private `/try-on/photos`, `/try-on/jobs`, start/status/input/result/save/cancel/delete. Owner-scoped and generation gated to local research. |
| Entities | Existing owner-scoped `tryon_photo`/`tryon_job` records with exact hashes, consent/license references and generation provenance; `MediaAsset` and `Look` references remain the target model. |
| AI/CV | Evaluate FASHN VTON v1.5, DWPose/YOLOX and FASHN human parser; inspect every component license and actual GPU feasibility. |
| Platforms | Shared backend GPU job; web/mobile private upload, progress, result preview and deletion. No assumption of on-device diffusion. |
| Dependencies/blockers | Separate CUDA environment now works on RTX 5050; all large checkpoints verified. Actual output has background/sleeve artifacts. Human parser's noncommercial license restricts the full pipeline. More paired quality evaluation, private job API/storage/ownership and product acceptance remain. |
| Acceptance | Actual weights loaded and inference finishes on permitted pair; measured duration/memory; visually inspect result; no synthetic success; cancellation prevents publishing late outputs; deletion removes media; owner isolation; consistent visualization/no-fit-guarantee labeling; existing app regression. |

## 5. Makeup preview — PARTIAL (existing B1)

| Dimension | Required and current behavior |
|---|---|
| User journey | Consent/capture → detect face → independently adjust lips, blush and eyeshadow → compare/reset → save look. |
| Screens | Existing BeautyStudio: independent lipstick/blush/eyeshadow controls, comparison/reset and no-face guidance. |
| APIs | Existing `/beauty/status`, `/beauty/photos` and private image/delete, `/beauty/looks` and private image/delete. |
| Entities | Existing owner-scoped beauty photos/looks with effect settings, landmarks and rendered preview; B4 boards reference retained beauty looks without copying media. |
| AI/CV | Existing browser MediaPipe landmarks and canvas region overlays; not automatic shade matching or a cosmetic outcome guarantee. |
| Platforms | Web canvas/WebGL vs Expo-compatible camera/rendering adapters; equivalent saved settings; private camera/gallery permissions. |
| Dependencies/blockers | Landmark model/license, assets, occlusion/pose support and validation across skin tones/lighting. |
| Acceptance | Three independently adjustable regions; no-face/multiple-face errors; no eye/mouth spill; reset/before-after; deletion; real web/mobile image rendering, not a static mock. |

## 6. Korean-inspired seasonal color analysis — PARTIAL (existing B2)

| Dimension | Required and current behavior |
|---|---|
| User journey | Lighting guidance → capture → digital draping → compare palette candidates → explain uncertainty → user override/save. |
| Screens | Existing PersonalColorStudio: palettes, draping/comparison, lighting guidance, favorites and preferences. |
| APIs | Existing `/color/status`, GET/PUT/DELETE `/color/profile`, `/color/favorites` and shade deletion. |
| Entities | Existing ColorPreference model/additive migration, favorite shades and saved user choices; B4 snapshots the palette when explicitly requested and preserves it after later profile changes. |
| AI/CV | Existing face-aware canvas draping with centered no-face fallback. Palettes are user-selected exploration, not inferred biological undertone or scientific classification. |
| Platforms | Shared analysis schema; web/mobile rendering with device white-balance caveats and permission controls. |
| Dependencies/blockers | Permissioned diverse validation data, lighting robustness and clear subjective methodology. |
| Acceptance | Poor-light/no-face handling; real drape previews; explain candidates; manual override persists; no darkness/ethnicity-based season rule or definitive undertone claim. |

## 7. Foundation shade exploration — NOT_STARTED

| Dimension | Required and current behavior |
|---|---|
| User journey | Capture/lighting check → compare depth/undertone swatches → optionally explore verified product shades → save preference. |
| Screens | Proposed Foundation explorer with side-by-side swatches, manual controls and source disclosure. |
| APIs | Proposed `/foundation/previews`, shade catalogue search and preferences. |
| Entities | Proposed ShadePreference, ShadeProduct, preview MediaAsset, source/freshness metadata. |
| AI/CV | Optional face regions/color correction and visualization; no guaranteed matching algorithm exists here. |
| Platforms | Camera/display calibration caveats apply to both platforms; persist settings rather than claiming pixel-identical displays. |
| Dependencies/blockers | Licensed, verified shade data, image/display uncertainty and testing across skin tones. |
| Acceptance | Real controls change rendering; invalid light yields uncertainty; sourced shades; no invented product names or exact-match guarantees; reset/delete/privacy checks. |

## 8. Glasses and accessory previews — NOT_STARTED

| Dimension | Required and current behavior |
|---|---|
| User journey | Capture → choose licensed item → align/scale → compare → save/remove from look. |
| Screens | Proposed Accessories Studio, glasses/ear/neck categories, fit controls, before/after. |
| APIs | Proposed `/accessories`, preview settings and private assets. |
| Entities | Proposed AccessoryAsset, AccessoryPreview, Look references. |
| AI/CV | Face/ear/neck anchors, pose-aware 2D/3D transforms, occlusion; evaluate asset/model licenses. |
| Platforms | Browser and Expo rendering implementations share settings; mobile tracking performance tested separately. |
| Dependencies/blockers | Suitable assets, occlusion, lighting and multiple-face handling. |
| Acceptance | Actual anchored rendering follows permitted image/pose; manual adjustment; failure states; deletion; no dimensional-fit guarantee without calibration. |

## 9. Digital wardrobe — NOT_STARTED

| Dimension | Required and current behavior |
|---|---|
| User journey | Add owned garment → correct metadata → categorize/favorite/filter → combine items → save outfit → edit/delete. |
| Screens | Proposed My Closet, item capture/detail, filters and outfit builder. Current saved designs are not these screens. |
| APIs | Proposed `/wardrobe/items`, private item images, `/outfits`. Existing recognition can be reused after adaptation. |
| Entities | Proposed WardrobeItem, WardrobeImage, Outfit/OutfitItem and Look. |
| AI/CV | Optional real garment recognition and background segmentation; manual metadata remains first-class. |
| Platforms | Shared inventory and ownership; web/mobile uploads, private thumbnails/cache invalidation. |
| Dependencies/blockers | Asset lifecycle, taxonomy mappings, image permissions, migrations and API pagination. |
| Acceptance | Real CRUD/reload; every outfit references owned IDs; cross-user access denied; deleted images purged; filters/favorites and cross-platform synchronization tested. |

## 10. Personalized LLM fashion stylist — NOT_STARTED

| Dimension | Required and current behavior |
|---|---|
| User journey | Opt into preferences/context → ask for advice → receive grounded outfit choices/reasons → revise → save look. |
| Screens | Proposed AI Stylist conversation, evidence/item cards, controls and saved recommendations. |
| APIs | Proposed `/stylist/sessions`, `/stylist/recommendations`, consent and deletion. |
| Entities | Proposed StyleProfile, StylistSession, Recommendation and linked real item IDs. |
| AI/CV | Evaluate actual LLM + structured retrieval/constraint validation; Qwen extraction is not styling inference. |
| Platforms | Shared chat/recommendation API, cancellation and retained history; server credentials never in web/mobile bundles. |
| Dependencies/blockers | Wardrobe/catalogue grounding, permissioned preferences, model license/runtime, external-destination approval if used. |
| Acceptance | Real LLM execution recorded; no invented owned items/prices; enforce budget/coverage/preferences; prompt-injection resilience; explicit uncertainty and feedback; reproducible evaluated cases. |

## 11. Occasion-based outfit planning — NOT_STARTED

| Dimension | Required and current behavior |
|---|---|
| User journey | Enter event/time/dress code/budget → choose or revise outfit → save plan → revisit. |
| Screens | Proposed Occasion Planner, constraints form, outfit comparisons and saved plan detail. |
| APIs | Proposed `/occasions`, `/outfit-plans`; calendar/weather integrations only if explicitly added. |
| Entities | Proposed Occasion, OutfitPlan, OutfitPlanItem and Look. |
| AI/CV | Deterministic constraint filtering plus optional real grounded stylist; no AI required to save a manual plan. |
| Platforms | Shared plan records; local date/time handling and optional notification/calendar permissions on mobile. |
| Dependencies/blockers | Wardrobe/outfit model and optional stylist; no fabricated weather or availability. |
| Acceptance | Constraints are visible and respected; real item references; manual edits persist; timezone/date behavior; cross-user isolation and real mobile/web reload. |

## 12. Tailoring briefs and fitting feedback — PARTIAL

| Dimension | Required and current behavior |
|---|---|
| User journey | Approve design + measurement version → confirm → PDF → tailoring request → record fit feedback. Existing web PDF/feedback works. |
| Screens | Existing review/export, confirmed versions and fit history; future connected look and Expo export/share. |
| APIs | Existing POST confirm, GET `/designs/{id}/brief.pdf?version=`, POST design feedback and GET `/feedback`; new guarded request APIs. |
| Entities | Existing immutable embedded design/measurement versions, feedback, tailoring_request. |
| AI/CV | None needed for PDF/feedback; actual approved AI review provenance retained where used. |
| Platforms | Web PDF verified; Expo file download/share and historical snapshot display absent. |
| Dependencies/blockers | Applink live blockers, mobile, tested Bangla/Unicode shaping and production migrations/retention. |
| Acceptance | Actual readable PDF from correct approved snapshot; escape user text; historical versions unchanged; feedback persists; mobile export; sharing never silently leaks private data. |

## 13. Shop and product discovery — NOT_STARTED

| Dimension | Required and current behavior |
|---|---|
| User journey | Search/filter real products → inspect source/price freshness → compare with look → visit verified retailer. |
| Screens | Proposed Shop & Discover, product detail/source disclosure and saved products. |
| APIs | Proposed `/catalogue/products`, sourced ingestion/search and saved-product endpoints. |
| Entities | Proposed Product, Variant, Retailer, PriceObservation, Source and SavedProduct. |
| AI/CV | Optional real image/text retrieval; catalogue-backed stylist recommendations only. |
| Platforms | Shared real catalogue; external-link handling, disclosure and favorites on web/Expo. |
| Dependencies/blockers | Data/API permission, retailer feed/license, price/stock freshness and affiliate disclosures. Checkout is not assumed. |
| Acceptance | Every listing has real source; stale data labeled; no invented prices/stock; links valid; filters/pagination and mobile accessibility work. |

## 14. Real Applink SMS and approved OTP — BLOCKED

| Dimension | Required and current behavior |
|---|---|
| User journey | Approve design/sharing → create preview → explicitly approve SMS → accepted/delivered status → optional tailor reply. OTP is separately approved. |
| Screens | Existing guarded tailoring request component, status refresh, labeled legacy simulator and disabled phone-verification interface. |
| APIs | Existing `/sms/status`, design tailoring-request creation, list/get/send requests, protected `/applink/sms/{report,receive}`, disabled `/phone-verification/{status,request,verify}`. |
| Entities | Existing tailoring_request and legacy notification; no verified phone/subscription record. |
| AI/CV | None; real AppLink HTTPS SMS contract, protected callbacks and idempotency. |
| Platforms | Shared backend contract exists; only web client implemented. No credentials in client bundles. |
| Dependencies/blockers | Approved application ID/password, sending host public IP, sender/test number, tariff/charged party, HTTPS callback ingress and explicit send approval. OTP activates a subscription per documentation and remains disabled without approval. |
| Acceptance | Mock contracts stay separately labeled; actual approved gateway response + handset receipt + matched persisted DLR; optional real reply; no duplicate billing on timeout; OTP never claims verification without a real approved flow. |

## 15. Next.js website and Expo mobile app — PARTIAL

| Dimension | Required and current behavior |
|---|---|
| User journey | Use the connected fashion/beauty/tailoring journey on web and Android/iOS, with shared owned records and appropriate capture/export controls. |
| Screens | Existing responsive website; future Expo navigation and module screens. No mobile folder/package/build exists. |
| APIs | Existing FastAPI API/proxy; future shared typed client, platform base-URL config and media/job APIs. |
| Entities | Shared backend records; mobile-only secure session/cache metadata must not become divergent business storage. |
| AI/CV | Server model jobs shared; evaluate platform-supported local landmark/rendering libraries separately. |
| Platforms | Next.js exists; Expo Android/iOS implementation and physical-device validation absent. |
| Dependencies/blockers | Mobile workspace, secure storage, camera/gallery permission UX, private cache cleanup, device-reachable approved backend and build/signing setup. |
| Acceptance | Real Expo Android run and iOS run/build evidence identified separately; login/logout, uploads, review, jobs, deletion and PDFs on devices; no localhost-to-laptop confusion; regression of existing website. |

## B4. Complete My Look — PARTIAL (verified browser board)

| Dimension | Required and current behavior |
|---|---|
| User journey | Sign in → select owned garment/version → optionally select saved makeup, saved palette and a compatible genuine B3 result → add accessory colors, occasion and notes → save/reopen/edit/duplicate/delete. See [B4 report](../ai/B4_COMPLETE_MY_LOOK.md). |
| Screens | Existing responsive `CompleteMyLook` panel with desktop board and mobile control sheet; no dedicated URL route and no generated composite canvas. |
| APIs | Existing `/complete-looks/options`, GET/POST `/complete-looks`, GET/PUT/DELETE `/complete-looks/{id}`, POST `/complete-looks/{id}/duplicate`, and private `media/{role}` routes. All records are owner-scoped. |
| Entities | Existing `complete_look` record with immutable design/palette snapshots, retained linked IDs, availability flags, accessory ideas and representation text. Source media are referenced, never copied. |
| AI/CV | None in B4. Makeup landmarks/renderer come from B1, palette from B2, and try-on from genuine reused B3 output. The opt-in acceptance test aborts `/analyze` and `/start` and starts no new GPU job. |
| Platforms | Responsive web only. No Expo B4 screen, camera-first flow or device evidence. |
| Dependencies/blockers | No anchored glasses/ear/neck accessory assets or renderer, no generated full-body beauty composite, no real catalogue products, and no native mobile implementation. |
| Acceptance | Backend board-contract tests, frontend contract tests, unit/typecheck/build, and one opt-in Playwright acceptance passed; automation verified handoffs, snapshots, persistence, rejection of invalid references, owner isolation, stale-link messaging, no overflow and mobile sheet behavior. Human visual inspection was not claimed. |

# Blueprint additions and screen coverage — 2026-11-26

This update supplements the original module matrix; source requirements are [PRODUCT_BLUEPRINT.md](PRODUCT_BLUEPRINT.md) and [UX_SPECIFICATION.md](UX_SPECIFICATION.md). A shared panel is not evidence of a finished dedicated screen.

| UX screens | Current evidence | Status |
|---|---|---|
| 01 Account, 02 Workspace | Existing authenticated website and private records; no full onboarding/device verification | PARTIAL |
| 03 Measurements | Approved versioned profiles, guide, unit conversion, physical-unit validation | PARTIAL |
| 04 Fit Avatar, 08 Avatar Outfit Preview | Profile panel: saved height/base/view with measurement snapshot; approximate 2D proportions and optional color/length/silhouette overlay | PARTIAL |
| 05 Inspiration, 06 AI Review | Private upload, actual local Qwen suggestions, correction and approval | PARTIAL |
| 07 Visual Design Studio | Existing vector controls plus front/back construction notes; unsupported visual changes explicitly text-only | PARTIAL |
| 09 Try-On Studio | B3 loopback website panel with real local CUDA output, consent, comparison, save/reload/download/delete; artifacts, licensing and customized garment pixels remain gated | PARTIAL |
| 10 Tailoring Sheet | Authenticated preview and versioned PDF; reference/front/back schematic page plus measurements/construction page | PARTIAL |
| 11 Tailoring Requests | Consent, request persistence and guarded Applink adapter; no approved live transaction | BLOCKED |
| 12 My Designs, 19 Fit History | Saved designs, immutable confirmed versions, feedback; editor draft kept through navigation/reload within tab | PARTIAL |
| 13 Beauty Home, 14 Personal Color, 15 Makeup, 16 Complete Look | B1/B2 studios and B4 linked-record board exist on responsive web; foundation, anchored accessories, generated full-body composite and Expo remain absent | PARTIAL |
| 17 Closet, 18 AI Stylist | Required; no real implementation | NOT_STARTED |
| 20 Profile/Privacy | Existing session/account controls; complete privacy/export/deletion screen outstanding | PARTIAL |

## Additional module: measurement-informed avatar

| Requirement | Contract and evidence |
|---|---|
| User journey | Approve measurements → supply height → choose estimated front/side/back view → optionally overlay current silhouette → save/load settings |
| Frontend | My SilaiID profile panel; no dedicated 3D screen |
| Backend APIs | Authenticated GET/POST `/api/v1/avatars` |
| Database | Owner-scoped `record(kind=avatar)` with measurement snapshot, height, base, view and limitations; no schema replacement |
| AI/CV | Deterministic 2D illustration; circumference-derived widths and estimated landmarks; no inference or body reconstruction |
| Cross-platform | Responsive web only; native Expo interaction/accessibility and secure storage still required |
| Status | PARTIAL |
| Dependencies/blockers | Accurate reconstruction needs additional validated inputs/technology; no drape, ease or fit simulation; separate 3D implementation required by later release |
| Acceptance tests | Explicit height required; selected version/view persisted; another account cannot access measurements/avatar; reset preserves measurements; limitations visible |

## Release A specification improvements

Construction and finished-dimension fields persist in design drafts and immutable confirmed versions. PDF tests verify two-page output, body-versus-garment dimensions, historical construction isolation and invalid dimension rejection. Authenticated PDF preview displays the latest confirmed version, not unsaved edits. Long content may use extra pages. Unit switching preserves physical measurements and clears approval. Saved avatar tests verify ownership and measurement snapshots. These are incremental improvements, not completion of all blueprint screens.

