# Choosing who shares a commission note — deployment 2026-12-21

- Feature: each commission note has a tick box per salesperson (all ticked by default); the percentage of anyone unticked is split equally between the others with a share above 0%.
- Rules: administrator only; at least one salesperson; locked once the commission is received.
- Commit: `82d112f`
- Migration `0069_commission_note_recipients.sql` applied to production D1 (adds `commission_notes.excluded_sales`, default `[]`).
- Backup before migration: `~/corevity-backups/corevity-before-0069-2026-12-21.sql` (outside the repo).
- Worker version: `77c86232-9dbf-4892-8937-8acc813bdff9`; site returned 200.
- Not checked: production was not logged into / clicked through.
