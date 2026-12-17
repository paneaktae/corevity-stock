# Plan export: size on every machine — production deployment 2026-12-17

User reported sizes missing on some machines in the exported plan, then approved deploy. No migration.

- Commit: `8e0e1dc` on `main`. Checks: types, TypeScript, lint, 301 tests.
- Change: every machine shows width×depth (cm, as in the table): under the number when it fits,
  along the long side when narrow, beside the machine when tiny. The "show sizes" option still turns them off.
- Management Worker `fitness-equipment-manager`: `fa503237` → `391db41e-44c7-40ed-b97d-582c7aa5901b`.
  Catalog Worker unchanged.
- Verified live: version 391db41e at 100%; the site serves `index-BLl0pI8W.js`. Not signed in on production.
