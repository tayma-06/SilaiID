# Contributing

Thanks for improving SilaiID. Keep changes focused, tested and safe with user data.

## Setup

Follow the [quick start](README.md#quick-start). For local UI work without a model, set `VISION_PROVIDER=manual`. Add hosted or local AI only when needed.

## Before opening a change

```powershell
cd backend
.\.venv\Scripts\python -m pytest -q

cd ../frontend
npm test
npm run typecheck
npm run build
```

Run the Playwright suite (`npm run test:e2e`) when you change a browser flow and the app plus API are running.

## Conventions

- Never commit real keys, tokens, phone numbers or uploaded images. Use `.env` (ignored) or platform secrets.
- Keep provider secrets server-side. The browser must see only the destination and consent state.
- Add a regression test for behaviour changes. Test doubles prove contracts, not real model accuracy.
- Do not claim live SMS, billing or AI inference without dated evidence.
- Keep research-only integrations isolated behind their existing flags.

## Documentation

- Add current docs to the right folder under `docs/` and link them from [docs/README.md](docs/README.md).
- Put superseded audits and snapshots in `docs/archive/` instead of rewriting history.
- Update the root README when setup, deployment or user-visible behaviour changes.

## Commits and pull requests

Use a short imperative commit message, for example `Fix subscription retry idempotency`. In the pull request, state what changed, how it was verified, and any remaining risk or manual step.
