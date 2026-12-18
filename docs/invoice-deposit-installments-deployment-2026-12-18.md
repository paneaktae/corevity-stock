# Invoice deposit installments — production deployment 2026-12-18

User saw the UI locally, then approved deploy.

- Commit: `6a631dc` on `main`. Checks: types, TypeScript, lint, 302 tests.
- Backup first: `wrangler d1 export` → `~/corevity-backups/corevity-before-0063-2026-12-18.sql` (outside the repo).
- Migration `0063_invoice_deposits.sql` applied to production D1: new `invoice_deposits` table; each
  deposit-complete / payment-complete invoice with a deposit became one first installment.
  Checked after: 1 row for 1 invoice, sum of rows = sum of `invoices.deposit_minor`.
- Change: `POST /api/invoices/:id/deposits` adds installments while the invoice is deposit complete; the total
  may not pass the net payable (checked inside one D1 batch). `invoices.deposit_minor` stays the running total.
  The invoice page lists deposits and has an "add deposit" dialog (amount, date received, note).
- Management Worker `fitness-equipment-manager`: `1109b2ba` → `a3e2058d-5fcf-492c-84b6-00b3b81a4b5b`.
- Verified: site returns 200. Not signed in on production, so the new UI was not clicked through there.
- Not built: editing or deleting a recorded installment.
