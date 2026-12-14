# Catalog zero price — production deployment 2026-12-15

User approved commit and deploy of the public Catalog Worker.

- Commit: `fe7dd04` on `main`. Checks: types, TypeScript, lint, 244 tests.
- Change: a catalog price of 0 shows "Contact us for pricing" on share links and is sent to the
  website as no price.
- No database or management Worker change.
- Public Catalog Worker `fitness-equipment-catalog`: `7efbcb57` → `850ddcd2-2af6-4a59-bcd8-c7eb89fe98cb`.
- Verified live: the Functional Trainer catalog shows three enquiry labels, no 0 price, and keeps
  its 180,000 price; the website storefront endpoints return no 0 prices.
