# Signature boxes — production deployment 2026-12-16

User saw a screenshot, then approved deploy. No migration.

- Commit: `1493042` on `main`. Checks: types, TypeScript, lint, 269 tests.
- Change: quotations and invoices can end with two signature boxes (ผู้สั่งซื้อ / ผู้ออกเอกสาร, or
  Ordered by / Issued by). A checkbox in the preview popup shows or hides them; on by default and
  remembered per browser, not per document.
- Management Worker `fitness-equipment-manager`: `e39e8f3d` → `355c072e-1004-4269-9aa5-569fd4bf82eb`.
  Catalog Worker unchanged.
- Verified live: version 355c072e at 100%; the site serves `index-D0YNzuZ1.js`. Not signed in on production.
