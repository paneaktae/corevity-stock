# Gym space designer 3D view — production deployment 2026-12-16

User chose the "add a 3D view" option, saw screenshots, then approved deploy. No migration.

- Commit: `2712d0d` on `main`. Checks: types, TypeScript, lint, 272 tests, production build.
- Change: a 2D/3D toggle in the designer; `src/components/space3d/` holds a procedural model per
  equipment type and a three.js viewer (lazy chunk `Space3D-*.js`, about 145 KB gzipped). New
  dependency `three`. View only; arranging stays in the 2D plan. Rotation gives 2 facings, not 4.
- Management Worker `fitness-equipment-manager`: `1109b2ba` → `a1129d26-2061-4573-88eb-3d3809b9e8e6`.
  Catalog Worker unchanged.
- Verified live: version a1129d26 at 100%; the site serves `index-DVr1beKW.js` and `Space3D-J7nfdV-R.js`.
  Not signed in on production; not tried on a physical phone.
