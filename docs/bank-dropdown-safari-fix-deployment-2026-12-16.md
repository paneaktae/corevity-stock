# Bank dropdown fix for Safari — production deployment 2026-12-16

User approved deploy. No migration.

- Commit: `3a49086` on `main`. Checks: types, TypeScript, lint, 271 tests.
- Cause: Safari does not focus a button on click, so the bank name input blurred and the list closed
  before the click landed. The list and arrow now keep the input focused (`BankNameInput.tsx`).
- Management Worker `fitness-equipment-manager`: `e94b1d77` → `9139e882-089c-4394-bc95-18fd108d2d30`.
  Catalog Worker unchanged.
- Verified live: version 9139e882 at 100%; the site serves `index-CBMwn_PT.js`. Tested in Chromium only,
  not on Safari or on the affected machine.
