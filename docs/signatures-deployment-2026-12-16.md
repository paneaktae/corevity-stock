# Salesperson signatures — production deployment 2026-12-16

User saw screenshots, then approved deploy.

- Commit: `0b601ee` on `main`. Checks: types, TypeScript, lint, 271 tests.
- Change: each signed-in person can draw or upload their own signature (Settings > Sales); quotations
  and invoices print the creator's name and signature in the issuer box. Read live, not locked to the
  document; shown on drafts too.
- D1 backup: `output/d1-backup-2026-12-16-pre-0062.sql`. Migration `0062_salesperson_signature.sql`
  (one column) was rehearsed on a copy of the backup (3 salespeople, all named), then applied remotely.
- Management Worker `fitness-equipment-manager`: `355c072e` → `e94b1d77-7112-4356-bc55-fdf95a7d5bce`.
  Catalog Worker unchanged.
- Verified live: version e94b1d77 at 100%; the site serves `index-UjLEVE8T.js`; anonymous
  `/api/salespeople/me/signature` returns 401. Not signed in on production.
