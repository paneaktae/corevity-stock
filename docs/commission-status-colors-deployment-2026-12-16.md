# Commission status colours and date label — production deployment 2026-12-16

User saw a screenshot, then approved deploy. No migration.

- Commit: `5730e0c` on `main`. Checks: types, TypeScript, lint, 259 tests.
- Change: status tabs use the same colours as the status on each row; "paid date" now reads
  "Customer paid on" (ลูกค้าชำระครบเมื่อ) on the commission list and note pages.
- Management Worker `fitness-equipment-manager`: `295d575e` → `feb9e74d-b4f9-4b47-910f-1328af550664`.
  Catalog Worker unchanged.
- Verified live: version feb9e74d at 100%; the site serves `index-vi6m5eEu.js` and `index-C4dlA5JQ.css`.
  Not signed in on production.
