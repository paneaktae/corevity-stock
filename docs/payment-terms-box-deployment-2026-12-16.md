# Payment terms inside the payment box — production deployment 2026-12-16

User saw a screenshot, then approved deploy. No migration.

- Commit: `7f84b4d` on `main`. Checks: types, TypeScript, lint, 264 tests.
- Change: quotations and invoices show payment terms inside the "payment information" box, under the bank
  account (or alone when no account is shown); delivery and warranty terms and notes stay in "Terms".
- Management Worker `fitness-equipment-manager`: `bd162881` → `6c34c77d-e941-4072-a711-284028e85e56`.
  Catalog Worker unchanged.
- Verified live: version 6c34c77d at 100%; the site serves `index--kl_aXmr.js` and `index-D-UIw5zl.css`.
  Not signed in on production.
