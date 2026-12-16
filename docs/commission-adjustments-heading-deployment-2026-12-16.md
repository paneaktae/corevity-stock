# Commission note heading — production deployment 2026-12-16

User found the "Sales amount" heading unclear, then approved deploy. No migration.

- Commit: `bb7e509` on `main`. Checks: types, TypeScript, lint, 280 tests.
- Change: the section holds adjustments (charges added; discount and included VAT deducted), so the
  heading is now รายการบวก / หัก จากยอดขาย (Sales adjustments (add / deduct)).
- Management Worker `fitness-equipment-manager`: `aa49ca44` → `3984dab2-2986-4bc2-a076-6a85d968e143`.
  Catalog Worker unchanged.
- Verified live: version 3984dab2 at 100%; the site serves `index-Di1GKWJ3.js`. Not signed in on
  production.
