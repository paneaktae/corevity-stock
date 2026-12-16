# Commission notes — production deployment 2026-12-16

User approved commit, D1 backup, migration and deploy.

- Commit: `8c3f902` on `main`. Checks: types, TypeScript, lint, 257 tests; list, note and Sales
  summary screens viewed on the local dev server.
- Change: one commission note per paid (PAYMENT_COMPLETE) THB invoice, commission 15% of profit
  (0 on a loss); every figure editable, or recalculated from the invoice. Menu `/commissions`; Sales
  summary shows total commission and commission per invoice. Invoices paid earlier get their note the
  first time notes or the summary are opened.
- D1 backup: `output/d1-backup-2026-12-16-pre-0058.sql`. Migration `0058_commission_notes.sql`
  (new table only) was rehearsed on a copy of the backup, then applied remotely.
- Management Worker `fitness-equipment-manager`: `06af8e42` → `191c1945-c9cf-43d7-bcdc-298507c21e7c`.
  Catalog Worker unchanged.
- Verified live: version 191c1945 at 100%; the site serves `index-Bs2afdEs.js`; anonymous
  `/api/commissions` returns 401. Not signed in on production.
