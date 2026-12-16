# Withholding tax from the fees as entered — production deployment 2026-12-16

User asked that VAT not be taken out of the base, then approved deploy. No migration.

- Commit: `a1f85a0` on `main`. Checks: types, TypeScript, lint, 268 tests.
- Change: withholding tax is 3% of delivery plus installation fees as entered, also when prices include
  VAT (2,000 gives 60; before this it gave 56.07). Note: Thai practice usually takes it from the amount
  before VAT, which the user was told.
- Management Worker `fitness-equipment-manager`: `664920ad` → `1662ea3e-d623-4fba-acf4-7a4d0529d179`.
  Catalog Worker unchanged.
- Verified live: version 1662ea3e at 100%; after a short delay the site served `index-D08uABUI.js`.
  Not signed in on production.
- `QT-2026-0001` (draft) still stores 56.07 until it is saved again.
