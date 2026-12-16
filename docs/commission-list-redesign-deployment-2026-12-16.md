# Commission list redesign — production deployment 2026-12-16

User saw screenshots, then approved deploy. No migration.

- Commit: `2f30dca` on `main`. Checks: types, TypeScript, lint, 259 tests; desktop and mobile widths
  viewed on the local dev server.
- Change: totals strip with the commission highlighted, status tabs with counts, month names, and one
  clickable row per note instead of a table.
- Management Worker `fitness-equipment-manager`: `5166b0f4` → `295d575e-8fcc-44bc-925a-2ea966313196`.
  Catalog Worker unchanged.
- Verified live: version 295d575e at 100%; the site serves `index-CQyPpYP7.js` and `index-DnL1b5cQ.css`.
  Not signed in on production.
