# Sold equipment purchase cost edit — production deployment 2026-12-16

User approved commit and deploy. No migration, no D1 backup needed (no schema change).

- Commit: `c9d7b4e` on `main`. Checks: types, TypeScript, lint, 248 tests.
- Change: the purchase cost of SOLD equipment can be corrected in Inventory; the selling price stays
  locked as sale history. The corrected cost is also written to `product_sales.purchase_cost`, which the
  sales and profit reports read, and an activity row `sold_cost_updated` records old and new values.
- Management Worker `fitness-equipment-manager`: `7a3bc205` → `6eabcf8b-6993-42b4-8b93-d79ba7a1aa7d`.
  Catalog Worker unchanged.
- Deploy notes: Cloudflare's deployments API again returned 500/10013; `npm run deploy` failed after
  uploading the version, and `wrangler versions deploy 6eabcf8b…@100` succeeded on the third try.
- Verified live: version 6eabcf8b at 100%; the site serves the new `index-*.js`; anonymous
  `/api/products` returns 401. The edit was tested locally only, not on production data.
