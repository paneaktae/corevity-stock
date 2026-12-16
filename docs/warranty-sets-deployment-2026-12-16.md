# Warranty sets and withholding base — production deployment 2026-12-16

User saw screenshots, then approved deploy.

- Commit: `accadf7` on `main`. Checks: types, TypeScript, lint, 266 tests.
- Change: Settings has a "Warranty" tab with reusable sets (covered part and period, plus exclusions);
  quotations and invoices keep a copy of the chosen set and print it in a box with an orange header.
  Withholding tax 3% is now taken from the delivery and installation fees only (excluding VAT).
  Documents saved before this keep their stored tax amount until saved again as drafts.
- D1 backup: `output/d1-backup-2026-12-16-pre-0061.sql`. Migration `0061_warranty_sets.sql` was
  rehearsed on a copy of the backup (6 quotations, 2 invoices unchanged), then applied remotely.
- Management Worker `fitness-equipment-manager`: `6c34c77d` → `3c3e29b9-9318-42fd-8e02-c4eb602a185e`.
  Catalog Worker unchanged.
- Verified live: version 3c3e29b9 at 100%; the site serves `index-bz1432cB.js` and `index-DGBBrgpP.css`;
  anonymous `/api/warranty-sets` returns 401. Not signed in on production.
- Note: `QT-2026-0001` (accepted) still stores the old withholding amount 4,261.68 (new rule: 56.07).
