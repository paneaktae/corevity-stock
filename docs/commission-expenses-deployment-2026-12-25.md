# Commission notes: company expenses deducted and paid — deployment 2026-12-25

- Feature: unpaid expenses can be selected on a commission note. They come off the commission before salespeople get their share; marking the commission received records them as paid by that note (payment method `COMMISSION`, note number as reference), and undoing the receipt makes them unpaid again.
- Rules: an expense is on one note at most, cannot exceed the commission left, and cannot be changed, voided or paid another way while selected. Partly paid expenses are not offered. The "commission not received" alert shows the amount before deductions; lists, shares and the sales summary use the amount after them.
- Commit: `b3de7ea`
- Migration `0074_commission_note_expenses.sql` (new table, nullable `expense_payments.commission_note_id`, five triggers) rehearsed on a copy of the backup, then applied to production D1.
- Backup before migration: `~/corevity-backups/corevity-before-0074-2026-12-24.sql` (outside the repo).
- Built and deployed from a clean checkout of the commit; type check, lint and 332 tests passed.
- Worker version: `ae0745ff` → `43788adf-caf1-42ac-8c85-cd4fa457248a`. Catalog Worker unchanged.
- Checked: site returned 200, live bundle identical to the build, commission and expense totals unchanged by the migration, API without login returns 401. For the first minutes some requests still got the previous version.
- Not checked: production was not logged into / clicked through; no real LINE message was sent.
