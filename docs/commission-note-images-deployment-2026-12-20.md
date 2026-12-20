# Commission note images — deployment 2026-12-20

- Feature: a commission note can have up to 5 images (JPEG/PNG/WEBP, max 10 MB each), stored in R2 under `commissions/<noteId>/images/`.
- Limit enforced in the UI, the API (409) and a D1 trigger.
- Commit: `d84438d`
- Migration `0066_commission_note_images.sql` applied to production D1 (new table, index and trigger only).
- Backup before migration: `~/corevity-backups/corevity-before-0066-2026-12-20.sql` (outside the repo).
- Worker version: `2c821410-da8d-4fe2-9857-425577f0ca6b`; site returned 200.
- Not checked: production was not logged into / clicked through.
