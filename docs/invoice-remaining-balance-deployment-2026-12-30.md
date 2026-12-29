# Invoices: remaining balance recorded when marked paid — deployment 2026-12-30

- Feature: marking a deposit invoice as paid adds what was left to its deposit history, dated that day (Bangkok), and the confirmation shows the amount. A paid invoice shows no balance due on screen or on its documents. Invoices paid in one go get no entry.
- Commit: `4370fa9`
- Migration `0075_paid_invoice_remaining_balance.sql` does the same for invoices already paid, dated the day they were marked paid. Rehearsed on a copy of the backup, then applied to production D1; it changed one invoice.
- Backup before migration: `~/corevity-backups/corevity-before-0075-2026-12-30.sql` (outside the repo).
- Type check, lint and 334 tests passed.
- Worker version: `046e5930` → `e41edbd3-593c-4c27-bc2c-9060202b2b1c`. Catalog Worker unchanged.
- Checked: live bundle identical to the build (the first request after the deploy still got other content), API without login returns 401.
- Not checked: production was not logged into / clicked through; the PDF was not opened.
