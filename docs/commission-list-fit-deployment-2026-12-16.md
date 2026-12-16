# Commission list fits the screen — production deployment 2026-12-16

User approved commit and deploy. No migration.

- Commit: `73082b5` on `main`. Checks: types, TypeScript, lint, 259 tests; table width measured at
  375–1440 px on the local dev server with no sideways scrolling.
- Change: related facts share a column (note, customer and invoice; status and paid date); narrow
  screens show one card per note.
- Management Worker `fitness-equipment-manager`: `8ae58b6c` → `5166b0f4-8678-4401-9add-dc2dc89bcd13`.
  Catalog Worker unchanged.
- Verified live: version 5166b0f4 at 100%; the site serves `index-BCxpBdCn.js` and `index-BX_09FxQ.css`.
  Not signed in on production.
