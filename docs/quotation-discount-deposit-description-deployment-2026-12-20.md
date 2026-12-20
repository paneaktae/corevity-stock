# Per-unit discount, quotation deposit %, hide item description — production deployment 2026-12-20

User saw the UI locally (screenshots), then approved deploy.

- Commit: `0cc1ee1` on `main`. Checks: types, TypeScript, lint, 309 tests.
- Backup first: `wrangler d1 export` → `~/corevity-backups/corevity-before-0064-2026-12-20.sql` (outside the repo).
- Migrations applied to production D1:
  - `0064_item_show_description.sql`: `show_description` (default 1) on `quotation_items` and `invoice_items`.
  - `0065_quotation_deposit_percent.sql`: `deposit_percent_bps` (default 0) on `quotations`.
  - Checked after: all 41 quotation items and 8 invoice items show their description; all 8 quotations have no deposit.
- Changes:
  - Item discount is entered per unit in the quotation form and the invoice draft editor. It is still stored per
    line (`discount_minor`), so existing documents keep their totals; old line discounts that do not divide evenly
    read back to the same satang. Print and PDF show "Discount / unit".
  - Quotation deposit: a percentage of the net payable (after withholding tax). The amount and the balance after
    it show in the form summary, the detail page, print and PDF. The payment-terms text fields are unchanged.
    The deposit is not carried into the invoice.
  - Each item can hide its description on printed quotations and invoices; the choice is copied to the invoice.
- Management Worker `fitness-equipment-manager`: `e6986c84` → `ef0afb0c-46b3-4ed5-ba9b-cd724fea4d9d`.
- Verified: site returns 200. Not signed in on production, so the new fields were not clicked through there.
- Open: the reported "item discount does not work" could not be reproduced (7,300 × 110 less 15 worked
  before and after this change); waiting for the user's exact steps.
