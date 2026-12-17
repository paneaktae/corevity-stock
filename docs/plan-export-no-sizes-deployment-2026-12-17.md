# Plan export: sizes only in the table — production deployment 2026-12-17

User asked to drop the size labels from the drawing (the equipment table already has them), then approved deploy. No migration.

- Commit: `f3d8cb9` on `main`. Checks: types, TypeScript, lint, 301 tests.
- Change: machine sizes removed from the drawing and the "show sizes" option removed; numbers, front arrows,
  wall dimensions and the equipment table stay.
- Management Worker `fitness-equipment-manager`: `391db41e` → `adfa22f8-928d-441e-b65b-d64eae0b5ef3`.
  Catalog Worker unchanged.
- Verified live: version adfa22f8 at 100%; the site serves `index-C_D0qPRv.js`. Not signed in on production.
