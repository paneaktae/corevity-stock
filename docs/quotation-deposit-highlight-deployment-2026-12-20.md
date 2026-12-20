# Deposit amount highlighted under the totals — production deployment 2026-12-20

User saw the UI locally (screenshots), then approved deploy. No migration, no D1 backup needed (display only).

- Commit: `dff581d` on `main`. Checks: types, TypeScript, lint, 309 tests.
- Change: a quotation's Payment terms show only "Deposit due (x%)". The deposit amount is a highlighted band
  under the totals (after Net payable when withholding tax is on): HTML print, React PDF, detail page and the
  form summary.
- Management Worker `fitness-equipment-manager`: `c6df54ff` → `0abe87d9-3592-4279-91f1-e84dc007a5ae`.
- Verified: site returns 200. Not signed in on production.
