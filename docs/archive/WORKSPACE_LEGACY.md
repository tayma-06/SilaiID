# Disconnected legacy Workspace screens

The playful redesign of `frontend/app/page.tsx` (commit `925c390`, "Integrate
playful app and fitting room navigation") replaced the earlier
Workspace/Atelier shell. The old screens were **not deleted**, to avoid an
unreviewed scope change and to keep the diff reviewable. This note records what
is disconnected so a future cleanup is a deliberate decision, not an accident.

## Status

`frontend/app/page.tsx` is the only route (`/`). It imports `VisionAnalysis`,
`FitAvatar`, `DesignSpecification`, `measurementUnits`, `TailoringRequests`,
`BeautyStudio`, `PersonalColorStudio`, `VirtualTryOn`, `CompleteMyLook`,
`AvatarStudio`, `PhotoMeasurements`, `lib/photoMeasurements` and `Mascots`.

It does **not** import any of the files below, and no other live component
imports them either. They remain on disk, are not reachable at runtime, and are
not covered by the current unit or E2E tests. They are **retained as-is** — not
restored into navigation and not deleted.

## Disconnected files and features

| File | Feature it used to provide |
|---|---|
| `frontend/app/components/Workspace.tsx` | Inspiration gallery, garment-type filters (Kameez/Kurti), "Saved ideas" favorites (save/remove), browse-inspiration entry |
| `frontend/app/components/AtelierNavigation.tsx` | Sidebar navigation, "Saved ideas" entry, quick "Search workspace" panel and `Ctrl K` shortcut |
| `frontend/app/components/AtelierDialog.tsx` | Modal dialog used by the two components above |
| `frontend/app/components/DesignEditor.tsx` | Style editor with undo/redo ("Undo style change"/"Redo style change") and `sampleColors` (imported only by `Workspace.tsx`) |
| `frontend/app/atelier.css` | Styling for the Atelier dialog/navigation |
| `frontend/app/workspace.css` | Styling for the gallery/workspace layout and contact sheets |

## What replaced their user goals

- Garment customisation now lives in the Design Studio section of
  `page.tsx` (neckline, sleeves, silhouette, colour palette, name, fabric,
  pattern), with the palette swatches exposing `aria-pressed`.
- Draft persistence survives navigation and reload via the redesigned shell
  (see the E2E test "a signed-in design draft survives navigation and a browser
  reload").
- Mobile navigation uses the redesigned "Open navigation"/"Close navigation"
  drawer (see the E2E test for mobile navigation).

## Deliberately not carried over

The old gallery filters, "Saved ideas" favourites, global workspace search and
undo/redo history are **not** part of the redesigned shell. They are
disconnected, not reimplemented. Whether to reintroduce, port or delete them
needs a product decision; nothing here should be read as approval to remove the
files.

## Verification

- `frontend/e2e/workspace.spec.ts` targets the redesigned shell only; its
  header comment notes that it superseded the earlier Workspace/Atelier
  screens.
- No `frontend/tests/*` file imports the disconnected components.
- Keeping these files does not affect the running app, but they are dead code
  for type/lint purposes and can be removed in a future, separately reviewed
  change if the product decides they will not return.
