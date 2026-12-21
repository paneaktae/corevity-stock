# Sales commission summary and salesperson payments — deployment 2026-12-21

- Feature: new menu "Sales commission summary" (`/sales-commission`): per-salesperson received / ready / waiting amounts, invoice counts and details, month filter, CSV; the share boxes moved out of Commission notes.
- Payments: the administrator records and undoes payments; only from commission the company has received. Paid notes lock their figures and receipt (API and D1 triggers).
- Commit: `3e747b5`
- Migration `0068_commission_payouts.sql` applied to production D1 (new table and three triggers).
- Backup before migration: `~/corevity-backups/corevity-before-0068-2026-12-21.sql` (outside the repo).
- Worker version: `5ed7bc76-d6cf-4cf2-b870-915fca521a51`; site returned 200.
- Not checked: production was not logged into / clicked through.
