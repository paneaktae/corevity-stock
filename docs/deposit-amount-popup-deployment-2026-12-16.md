# Deposit amount popup — production deployment 2026-12-16

User saw screenshots, then approved deploy. No migration.

- Commit: `d79f1ec` on `main`. Checks: types, TypeScript, lint, 272 tests.
- Change: marking an invoice "deposit complete" opens a popup asking for the amount received (above 0, at
  most the net payable) and shows the balance; `POST /api/invoices/:id/status` accepts `depositAmount`.
  The amount cannot yet be changed after it is recorded.
- Management Worker `fitness-equipment-manager`: `9139e882` → `1109b2ba-dae6-45d1-9812-31fcce5e5a63`.
  Catalog Worker unchanged.
- Verified live: version 1109b2ba at 100%; the site serves `index-B5jQwWS9.js`. Not signed in on production.
