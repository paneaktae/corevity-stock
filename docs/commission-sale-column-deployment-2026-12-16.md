# Commission list sale amount — production deployment 2026-12-16

User approved commit and deploy. No migration.

- Commit: `0ef0ec4` on `main`. Checks: types, TypeScript, lint, 259 tests.
- Change: the commission notes list shows the sale amount before VAT per note and as a total.
- Management Worker `fitness-equipment-manager`: `96a9088c` → `8ae58b6c-9676-4129-b279-5e788147ec01`.
  Catalog Worker unchanged.
- Verified live: version 8ae58b6c at 100%; the site serves `index-BDRpSLnb.js`. Not signed in on production.
