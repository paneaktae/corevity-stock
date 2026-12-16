# Warranty box English header "Period" — production deployment 2026-12-16

User asked for the wording, then approved deploy. No migration.

- Commit: `99549b7` on `main`. Checks: types, TypeScript, lint, 276 tests.
- Change: the English column header is "Period" (was "Duration"); Thai stays ระยะเวลา.
- Management Worker `fitness-equipment-manager`: `8be4ba2a` → `3a3b238d-c19c-476a-969a-1b3dda7fe419`.
  Catalog Worker unchanged.
- Verified live: version 3a3b238d at 100%; after under a minute the site served `index-zjixkd-X.js`.
  Not signed in on production.
