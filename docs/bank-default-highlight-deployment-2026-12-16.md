# Default bank account highlight — production deployment 2026-12-16

User saw a screenshot, then approved deploy. No migration.

- Commit: `e4efd66` on `main`. Checks: types, TypeScript, lint, 259 tests.
- Change: the default account card has a green border and background and a solid "default account" badge.
- Management Worker `fitness-equipment-manager`: `676ecaa1` → `b40e4e2a-e8df-4d70-ae17-fd7eae8227a6`.
  Catalog Worker unchanged.
- Verified live: version b40e4e2a at 100%; the site serves `index-BbngC0EF.js` and `index-Qum6LQWz.css`.
  Not signed in on production.
