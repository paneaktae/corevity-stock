# Document preview popup — production deployment 2026-12-16

User saw a screenshot, then approved deploy. No migration.

- Commit: `2b237bc` on `main`. Checks: types, TypeScript, lint, 268 tests.
- Change: the preview on quotations, invoices and delivery notes opens in a centred popup
  (`src/components/PreviewDialog.tsx`), full screen on phones; close with ✕, Esc or a click outside.
- Management Worker `fitness-equipment-manager`: `1662ea3e` → `e39e8f3d-952b-466d-9585-212b2366139a`.
  Catalog Worker unchanged.
- Verified live: version e39e8f3d at 100%; after under a minute the site served `index-BtrOKBH1.js`.
  Not signed in on production.
