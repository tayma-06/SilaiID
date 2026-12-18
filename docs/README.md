# SilaiID documentation

Start with the root [README](../README.md) for setup and the live deployment. This page is the map for the rest.

Status labels:

- **Current** - use this as the source of truth.
- **Evidence** - verified historical result; numbers and dates are snapshots.
- **Archive** - retained for provenance only. It may describe an older tree, deployment or test count.

## Product and design

| Document | Status | Purpose |
|---|---|---|
| [PRODUCT_SCOPE.md](product/PRODUCT_SCOPE.md) | Current | Locked product boundary, 15 modules and evidence policy. |
| [PRODUCT_BLUEPRINT.md](product/PRODUCT_BLUEPRINT.md) | Current | Vision, users and module blueprint. |
| [UX_SPECIFICATION.md](product/UX_SPECIFICATION.md) | Current | Information architecture, navigation and screen specification. |
| [FEATURE_MATRIX.md](product/FEATURE_MATRIX.md) | Evidence | Feature/acceptance matrix snapshot. |
| [IMPLEMENTATION_ROADMAP.md](product/IMPLEMENTATION_ROADMAP.md) | Current | Ordered implementation sequence. |
| [FULL_PRODUCT_ROADMAP.md](product/FULL_PRODUCT_ROADMAP.md) | Current | Long-term roadmap and repository/hardware audit. |
| [ATELIER_ASSETS.md](product/ATELIER_ASSETS.md) | Current | Generated-photography prompts, provenance and licensing notes. |

## AppLink, SMS and subscriptions

| Document | Status | Purpose |
|---|---|---|
| [APPLINK_INTEGRATION.md](applink/APPLINK_INTEGRATION.md) | Current | Architecture and verification for SMS, USSD, CaaS and subscriptions. |
| [APPLINK_SETUP.md](applink/APPLINK_SETUP.md) | Current | Portal provisioning fields, hosting notes and support draft. |
| [APPLINK_ENV_TEMPLATE.md](applink/APPLINK_ENV_TEMPLATE.md) | Current | Render/Vercel environment reference and callback URLs. |
| [APPLINK_RELEASE_AUDIT.md](applink/APPLINK_RELEASE_AUDIT.md) | Evidence | Service-by-service release audit snapshot. |
| [applink-verification.json](applink/applink-verification.json) | Evidence | Sanitized AppLink readiness evidence; values may be stale. |

## Garment AI and research

| Document | Status | Purpose |
|---|---|---|
| [GARMENT_AI.md](ai/GARMENT_AI.md) | Current | Hosted, local, remote and manual providers; setup, APIs and limits. |
| [REAL_INFERENCE_REPORT.md](ai/REAL_INFERENCE_REPORT.md) | Evidence | Local Qwen inference, GPU timings, evaluation and workflow evidence. |
| [B3_TRYON.md](ai/B3_TRYON.md) | Evidence | Local research try-on workflow, licensing and limits. |
| [B4_COMPLETE_MY_LOOK.md](ai/B4_COMPLETE_MY_LOOK.md) | Evidence | Styling-board contracts, storage, privacy and tests. |
| [vision-diagnostics.json](ai/vision-diagnostics.json) | Evidence | Environment/GPU diagnostic snapshot. |

## Operations

| Document | Status | Purpose |
|---|---|---|
| [FINALE_RUNBOOK.md](operations/FINALE_RUNBOOK.md) | Current | Demo, deployment and jury-question checklist. |
| [POSTGRESQL_MIGRATION.md](operations/POSTGRESQL_MIGRATION.md) | Current | Migration boundary and rehearsal requirements. |

## Archive

See [archive/README.md](archive/README.md). These files are historical snapshots kept for provenance, not current instructions.

## Other repository docs

- [Contributing](../CONTRIBUTING.md)
- [Security](../SECURITY.md)
- [Backend](../backend/README.md)
- [Frontend](../frontend/README.md)
- [Data and evaluation](../data/README.md)
- [Research try-on experiment](../experiments/tryon/README.md)
