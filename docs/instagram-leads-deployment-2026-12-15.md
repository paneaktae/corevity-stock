# Instagram leads — production deployment 2026-12-15

User approved commit, D1 backup, migration and deploy.

- Commit: `ab84500` on `main`. Checks: types, TypeScript, lint, 244 tests.
- Change: customers have an Instagram username; `/sales/instagram` creates the customer and lead
  in one step (`POST /api/leads/instagram`); lead sources gain `INSTAGRAM` and `TIKTOK`.
- D1 backup: `output/d1-backup-2026-12-15-pre-0054.sql`. Migration `0054_instagram_leads.sql`
  was rehearsed on an in-memory copy of the backup (lead data preserved), then applied remotely.
- Management Worker `fitness-equipment-manager`: `4337f0c6` → `95c83683-ef95-4bd3-bf15-1632c94389f1`.
  Catalog Worker unchanged.
- Verified live: the custom domain alternated between the old and new front-end bundle for a few
  minutes, then served `index-DGYDWFgO.js` consistently; anonymous `/api/leads` and
  `/api/leads/instagram` return 401. The new screens were tried locally only, not signed in on
  production.
