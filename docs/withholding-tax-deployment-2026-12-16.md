# Withholding tax 3% — production deployment 2026-12-16

User approved commit, D1 backup, migration and deploy.

- Commit: `34edbbf` on `main`. Checks: types, TypeScript, lint, 255 tests.
- Change: quotations and invoices have a "withholding tax 3%" option. The tax is 3% of the amount
  before VAT; the grand total is unchanged and a net payable line is shown and printed. Invoices inherit
  it from the quotation. Balance due (lists, reminders, delivery notes, open receivables) is net of it.
- D1 backup: `output/d1-backup-2026-12-16-pre-0057.sql`. Migration `0057_withholding_tax.sql` was
  rehearsed on a copy of the backup (2 invoices, 6 quotations, all off, no foreign key violations),
  then applied remotely.
- Management Worker `fitness-equipment-manager`: `6eabcf8b` → `06af8e42-a23d-4d6b-b830-fc81211c753d`.
  Catalog Worker unchanged. `npm run deploy` succeeded on the first try.
- Verified live: version 06af8e42 at 100%; the site serves `index-Bh3F1UrN.js`; anonymous
  `/api/invoices` returns 401. The new screens were tested locally only, not signed in on production.
