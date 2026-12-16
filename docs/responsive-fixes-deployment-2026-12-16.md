# Mobile and tablet layout fixes — production deployment 2026-12-16

User approved commit and deploy. No migration.

- Commit: `f8f6af0` on `main`. Checks: types, TypeScript, lint, 259 tests; all menu pages scanned at
  375, 768 and 1024 px on the local dev server with no page wider than the screen.
- Change: below 1150px the theme and sign-out buttons show icons only; between 761 and 1150px the world
  clocks sit on their own row; list toolbars wrap; below 700px commission notes display as cards.
- Management Worker `fitness-equipment-manager`: `3261b884` → `96a9088c-0311-4ddd-a545-6f1ff5de3775`.
  Catalog Worker unchanged.
- Verified live: version 96a9088c at 100%; the site serves `index-C0ZLJ85R.js` and `index-cO_ECPmp.css`.
  Not checked on a physical phone or tablet.
