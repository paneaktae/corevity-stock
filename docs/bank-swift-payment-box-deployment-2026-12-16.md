# SWIFT code and payment information box — production deployment 2026-12-16

User saw screenshots (and asked for softer colours), then approved deploy.

- Commit: `33477f7` on `main`. Checks: types, TypeScript, lint, 263 tests.
- Change: bank accounts have an optional SWIFT code (8 or 11 characters); quotations and invoices show a
  plain "payment information" box (logo, bank, account number, account name, SWIFT) on screen and in print.
- D1 backup: `output/d1-backup-2026-12-16-pre-0060.sql`. Migration `0060_bank_swift_code.sql` (one column)
  was rehearsed on a copy of the backup, then applied remotely.
- Management Worker `fitness-equipment-manager`: `ba7ca703` → `bd162881-e50d-4861-9d32-19381da17a37`.
  Catalog Worker unchanged.
- Verified live: version bd162881 at 100%; the site serves `index-wtX_qMPc.js` and `index-Vjt8r0Vi.css`;
  anonymous `/api/bank-accounts` returns 401. Not signed in on production.
- Follow-up for the user: the migrated account may still hold the bank name and SWIFT inside the account
  name field; edit it in Settings > Bank accounts.
