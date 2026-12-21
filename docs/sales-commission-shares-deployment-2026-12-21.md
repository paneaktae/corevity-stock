# Commission share per salesperson — deployment 2026-12-21

- Feature: the administrator sets each salesperson's percentage in Settings; every commission note shows each share of its commission, and the list shows totals per salesperson.
- Rules: team total at most 100%; shares round down to the satang; frozen when a note is marked received; unreceived notes follow current settings.
- Commit: `7207606`
- Migration `0067_sales_commission_shares.sql` applied to production D1 (adds `salespeople.commission_bps` default 0 and `commission_notes.shares`).
- Backup before migration: `~/corevity-backups/corevity-before-0067-2026-12-21.sql` (outside the repo).
- Worker version: `9e66497b-f002-4d73-a350-ebb4c3b1b568`; site returned 200. All shares are 0% until set.
- Not checked: production was not logged into / clicked through.
