# Delivery note proof photos — production deployment 2026-12-14

User approved commit, D1 backup, migration and deploy.

- Commit: `eac7547` on `main`. Checks: types, TypeScript, lint, 242 tests (one quotation concurrency
  test failed once with "Body has already been read", then passed in three further runs).
- Change: delivery notes take up to 10 proof-of-delivery photos (JPEG/PNG/WEBP, resized in the
  browser), stored in private R2 under `deliveries/<note>/photos/`. Cancelled notes take no new photos.
- D1 backup: `output/d1-backup-2026-12-14-pre-0053.sql`. Migration `0053_delivery_note_photos.sql`
  applied remotely.
- Management Worker `fitness-equipment-manager`: `5df50546` → `4337f0c6-b301-4f27-b11b-fff8b311e62b`.
  Catalog Worker unchanged.
- Verified live: custom domain serves `index-CND5ypsO.js` (matches `dist/client`); anonymous
  `/api/deliveries` returns 401. Upload was tried locally only, not signed in on production or on a phone.
