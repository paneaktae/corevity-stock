# Gym space designer equipment library — production deployment 2026-12-16

User saw screenshots, then approved deploy. No migration.

- Commit: `a3fbfb2` on `main`. Checks: types, TypeScript, lint, 276 tests, production build.
- Change: 98 equipment types (was 21) in `shared/space-equipment.ts`, shown by group with search; every
  type has a 3D model (`src/components/space3d/extra.ts`). Existing layout type keys are unchanged.
- Management Worker `fitness-equipment-manager`: `a1129d26` → `950be315-73a2-4801-9031-9d4fb680b485`.
  Catalog Worker unchanged.
- Verified live: version 950be315 at 100%; the site serves `index-Cn942jQ9.js`. `Space3D-B0YbD5RS.js`
  answered 500 once right after the deploy, then 200 with the built size. Not signed in on production.
