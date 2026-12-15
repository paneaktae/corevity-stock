# Bank accounts — production deployment 2026-12-16 (UTC 2026-12-15)

User approved commit, D1 backup, migration and deploy.

- Commit: `aafa7f1` on `main`. Checks: types, TypeScript, lint, 247 tests.
- Change: Settings holds a list of bank accounts (`/api/bank-accounts`); each quotation (only when
  "show bank account" is on) and each invoice picks one account. The account is stored on the document
  when it is saved (the default when none is chosen), so changing the default later does not alter it.
  Accounts used by documents cannot be deleted, only turned off. The print layout gains a "Bank" row.
- D1 backup: `output/d1-backup-2026-12-16-pre-0056.sql`. Migration `0056_bank_accounts.sql` was rehearsed
  on a copy of the backup (old settings account became the default account, both existing invoices were
  linked, no foreign key violations), then applied remotely.
- Management Worker `fitness-equipment-manager`: `db6d331b` → `7a3bc205-3f6e-4a95-9ca2-eb7efe85bafe`.
  Catalog Worker unchanged.
- Deploy notes: Cloudflare's deployments API answered HTTP 500 (code 10013) several times, even for
  re-deploying the already-live version. One of the retries nevertheless created the deployment
  (18:28:05 UTC), despite the error message, so check `wrangler deployments list` before retrying.
- Verified live: version 7a3bc205 at 100%; the site serves `index-Be_TEU3S.js` (the new bundle);
  anonymous `/api/bank-accounts` and `/api/invoices` return 401. The new screens were exercised by tests
  only, not signed in on production.
