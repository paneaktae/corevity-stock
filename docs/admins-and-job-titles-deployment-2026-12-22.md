# Several administrators and job titles — deployment 2026-12-22

- `AUTH_ADMIN_EMAIL` now takes a comma-separated list; production: analyziie@gmail.com, vorada.chun@gmail.com (approved by the administrator).
- Administrators: add users, commission shares and payments, slips, Gmail and Meta connections, other salespeople's catalog chats, mailbox failure alerts.
- Job titles (`salespeople.job_title`) are labels only and give no access. Set on production for the three team members with activity log entries.
- Commit: `06b14f9`
- Migration `0071_salesperson_job_title.sql` applied to production D1.
- Backup before migration: `~/corevity-backups/corevity-before-0071-2026-12-22.sql` (outside the repo).
- Worker version: `4ea9d382-065a-4c85-b505-468a76eb605c`; site returned 200.
- Not checked: production was not logged into / clicked through.
