# Gym space designer: automatic floor plan — production deployment 2026-12-16

User asked for auto generation, saw screenshots, then approved deploy. No migration.

- Commit: `f4b3787` on `main`. Checks: types, TypeScript, lint, 280 tests.
- Change: "จัดอัตโนมัติ" button. Six gym styles, walking space, balanced (under 75% used) or full
  density, optional reception. Rule-based (`shared/space-autolayout.ts`), rows from the back wall to
  the entrance; replaces the current floor's items, with an undo button.
- Not covered: doors, pillars, mirrors, non-rectangular rooms, choosing from stock.
- Management Worker `fitness-equipment-manager`: `3a3b238d` → `aa49ca44-635e-440f-acc6-67f3711e0018`.
  Catalog Worker unchanged.
- Verified live: version aa49ca44 at 100%; the site serves `index-uMsV_3ll.js`. Not signed in on
  production; the feature was exercised locally.
