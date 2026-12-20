# Payment terms inputs restored; deposit band restyled — production deployment 2026-12-20

User saw the UI locally (screenshots), then approved deploy. No migration, no D1 backup needed (no schema change).

- Commit: `789a680` on `main`. Checks: types, TypeScript, lint, 309 tests.
- Change:
  - The quotation form has its Thai/English Payment terms inputs again, prefilled from Settings for a new
    quotation. Payment terms print as free text on their own; they no longer mention the deposit.
  - The deposit percentage is a separate field. Its amount is the band under the totals (HTML print, React PDF,
    detail page, form summary), now an accent bar on the left instead of a filled box.
  - Drafts edited and saved between the 2026-12-20 deployments `d96332c0` and this one had their old
    payment-terms text cleared; that text is not recoverable from the app (the D1 backup
    `corevity-before-0064-2026-12-20.sql` predates those saves only if they were edited after the backup).
- Management Worker `fitness-equipment-manager`: `0abe87d9` → `a9fe5268-527e-44ee-8dfb-6ad695ce8f9e`.
- Verified: site returns 200. Not signed in on production.
