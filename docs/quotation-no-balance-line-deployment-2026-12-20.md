# Remove "Balance after deposit" from quotations — production deployment 2026-12-20

User asked for it, then approved deploy. No migration, no D1 backup needed (display only).

- Commit: `a5fb479` on `main`. Checks: types, TypeScript, lint, 309 tests.
- Change: a quotation now shows only "Deposit due (x%)" and its amount in Payment terms (HTML print, React PDF,
  detail page card). The balance line is gone there and from the deposit preview in the form.
- Management Worker `fitness-equipment-manager`: `d96332c0` → `c6df54ff-6cb1-4d2b-beb5-36b4f591233c`.
- Verified: site returns 200. Not signed in on production.
