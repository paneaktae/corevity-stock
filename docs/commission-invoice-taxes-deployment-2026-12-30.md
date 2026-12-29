# Commission notes: fees, VAT and withholding tax from the invoice — deployment 2026-12-30

- Feature: delivery, installation and other charges, VAT and withholding tax always come from the invoice and are read-only on the note. VAT shows in both the sales and the cost (no effect on profit).
- Rule: withholding tax comes off the sale and is also a cost, on the owner's explicit request. This deducts it twice on purpose; do not "fix" it without asking.
- Notes whose commission is not received yet are brought in line with their invoice when notes or reports are opened (logged in `activities` as `system`). Received notes keep their figures.
- Commit: `0e7e474`. No migration.
- Backup before deploy: `~/corevity-backups/corevity-before-commission-wht-2026-12-30.sql` (outside the repo).
- Type check, lint and 333 tests passed.
- Worker version: `43788adf` → `046e5930-69fc-4c48-b479-970ca99a64b1`. Catalog Worker unchanged.
- Checked: live bundle identical to the build, API without login returns 401.
- Not checked: production was not logged into, so the automatic update of open notes had not run yet at the time of writing.
