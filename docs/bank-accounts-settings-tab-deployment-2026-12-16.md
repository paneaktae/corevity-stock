# Bank accounts settings tab — production deployment 2026-12-16

User saw a screenshot, then approved deploy. No migration.

- Commit: `6b4c25b` on `main`. Checks: types, TypeScript, lint, 259 tests.
- Change: Settings has a "Bank accounts" tab; the list is no longer at the bottom of the Quotations tab.
- Management Worker `fitness-equipment-manager`: `feb9e74d` → `676ecaa1-78a3-4eea-957c-95360204e7b0`.
  Catalog Worker unchanged.
- Verified live: version 676ecaa1 at 100%; the site serves `index-s_bkbTVX.js` and `index-kJKdN3To.css`.
  Not signed in on production.
