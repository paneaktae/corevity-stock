# Deposit under Payment terms; payment-terms inputs removed — production deployment 2026-12-20

User saw the UI locally (screenshots), then approved deploy. No migration, no D1 backup needed (no schema change).

- Commit: `a2d3348` on `main`. Checks: types, TypeScript, lint, 309 tests.
- Change:
  - The quotation deposit ("Deposit due (x%)" and "Balance after deposit") prints and shows in the
    Payment terms block (HTML print, React PDF, detail page payment card), no longer under the totals or in the
    form summary.
  - The Thai/English payment-terms inputs are gone from the quotation form, and the company default is no longer
    pre-filled. Saving a draft clears its old free-text payment terms; documents not edited keep printing theirs.
  - Invoices keep their own payment-terms editing.
- Management Worker `fitness-equipment-manager`: `ef0afb0c` → `d96332c0-c794-4b91-98a0-27c119452ffa`.
- Verified: site returns 200. Not signed in on production, so the quotation form was not clicked through there.
