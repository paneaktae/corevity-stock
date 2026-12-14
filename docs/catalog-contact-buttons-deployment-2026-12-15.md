# Catalog WhatsApp and Instagram buttons — production deployment 2026-12-15

User approved commit, D1 backup, migration and deploy of both Workers.

- Commit: `2132e85` on `main`. Checks: types, TypeScript, lint, 244 tests.
- Change: catalog pages get WhatsApp and Instagram contact buttons (numbers editable in Settings);
  contact buttons stay visible in the flipbook view.
- D1 backup: `output/d1-backup-2026-12-15-pre-0055.sql`. Migration
  `0055_catalog_contact_channels.sql` rehearsed on an in-memory copy, then applied remotely.
- Management Worker `fitness-equipment-manager`: `95c83683` → `db6d331b-76c8-4e25-b146-fdaae9fba352`.
- Public Catalog Worker `fitness-equipment-catalog`: `6283b765` → `7efbcb57-51ee-4896-aecd-124526891316`.
  This also shipped `448b387` (where prices show), which had not reached this Worker before. At
  deploy time one active catalog hid prices on its private link and none showed them on the website.
- Verified live: a published catalog shows WhatsApp, Instagram, phone and email buttons at a
  375 px width. LINE and Facebook do not show because their URLs are empty in Settings. The
  button targets were not clicked on production.
