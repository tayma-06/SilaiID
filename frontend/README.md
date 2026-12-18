# Frontend

Next.js 16 / React 19 / TypeScript interface for the SilaiID tailoring workflow and fashion studios.

## Commands

```powershell
npm install
npm run setup:beauty-assets
npm run dev
npm test
npm run typecheck
npm run build
npm run test:e2e
```

`npm run dev` starts at <http://127.0.0.1:3000>. `npm run test:real` is the opt-in real-model test variant; it skips when the required services are unavailable.

## Layout

```text
app/page.tsx             main application shell
app/components/          workspace, studios and workflow components
app/lib/                 browser-only measurement, colour and beauty helpers
app/*.css                global and studio styles
tests/                   Vitest + Testing Library specs
e2e/                     Playwright specs
scripts/                 asset setup
```

## Environment

The browser calls the API directly in production:

```text
NEXT_PUBLIC_API_URL=https://silaiid-api.onrender.com
```

For local same-origin development it can stay blank and Next's rewrite uses `API_URL=http://127.0.0.1:8000`. Rebuild after changing a `NEXT_PUBLIC_*` value.

## Design and AI docs

- [Product scope](../docs/product/PRODUCT_SCOPE.md)
- [UX specification](../docs/product/UX_SPECIFICATION.md)
- [Garment AI](../docs/ai/GARMENT_AI.md)
- [Contributing](../CONTRIBUTING.md)
