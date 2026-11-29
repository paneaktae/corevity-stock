# Email inbox (Gmail + LINE alerts) — production deployment 2026-11-10

User explicitly requested "Commit and deploy".

- Commit: `f1635b7` on `main` (clean tree, pushed). Checks: 171 tests, TypeScript, lint.
- D1 backup: `output/d1-backup-2026-11-10-pre-0037.sql` (local, gitignored; 1.3 MB).
- Remote D1: applied `0037_gmail_inbox.sql` only (new tables `gmail_connection`, `gmail_oauth_states`,
  `email_messages`, `email_notifications`; no existing data changed).
- Management Worker `fitness-equipment-manager`: `8d05dd64` → `91bf6ea0-7569-4380-afc1-65e4bd9b563a`.
  New var `GMAIL_MAILBOX=info@corevityusedgym.com`. Catalog Worker unchanged.
- Verified live: custom domain and workers.dev serve `index-B2grdN1p.js` (contains the inbox UI);
  `/`, `/inbox`, `/catalogs` 200; anonymous `/api/email/status`, `/api/email/messages`,
  `POST /api/email/sync`, `/api/integrations/gmail/connect` all 401.
- **Not active yet:** `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` are not set, so the 5-minute cron
  skips Gmail and the inbox shows "not connected". Next: Google Cloud setup per
  `docs/gmail-inbox-setup.md`, `wrangler secret put` both values (needs approval), then the admin
  connects `info@corevityusedgym.com` in Settings → Integrations.
- No other secrets, Meta flags or access controls changed.

## Follow-up 2026-11-10: Google OAuth secrets

- The user set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` as production Worker secrets themselves
  (values never shared in chat). Verified by name with `wrangler secret list`.
- Remaining: the admin connects `info@corevityusedgym.com` in Settings → Integrations → Gmail inbox.

## Follow-up: backfill, Junk tab, HTML view (93cdc0c) and ads filter + call cap (286a35f)

- `93cdc0c`: migration `0038_email_html_backfill.sql` applied after backup
  `output/d1-backup-2026-11-10-pre-0038.sql`; Worker `0a66d85c` → `f2604655`. (`fbc29181`, `b129ccf1`,
  `0a66d85c` were "Secret Change" versions from setting the Google secrets; same code as `91bf6ea0`.)
- Observed after `93cdc0c`: sync runs failed with `GMAIL_SYNC_FAILED` from 17:43 to 17:50 UTC while
  the 50-per-page backfill ran (likely the per-invocation subrequest cap; exact cause not recorded).
  It recovered on its own at 17:50.
- `286a35f` (user requested "Commit and deploy"): Inbox shows only emails from people; ads/newsletters/
  sign-in/automated mail go to "Ads & alerts"; stored emails re-checked once; Gmail calls capped at 35
  per run, backfill 25 per page; unexpected errors now record their text. Worker `f2604655` →
  `470bbee2-60d4-47f7-a59c-62edd1408e63`, no migration.
- Verified: first run on `470bbee2` (17:55 UTC) succeeded with no error; backfill complete (109 emails,
  last 90 days); legacy-reason rows re-checked (0 left); Inbox view = 2 emails from people.

## Follow-up: conversations + Replied badge (8738387)

- User requested "Commit and deploy". Backup `output/d1-backup-2026-11-10-pre-0039.sql` (4.0 MB), then
  applied `0039_email_replies.sql` (replied_at, thread index, sent backfill state).
- Worker `470bbee2` → `beadaa9c-306d-4299-9b8d-cbec655b2c5f`; live HTML serves `index-DVdWRt3K.js`;
  anonymous `/api/email/threads/:id` 401.
- First run on `beadaa9c` (18:05 UTC): no error; sent backfill complete in one run; 1 of 109 emails
  marked replied. Not yet verified: a signed-in conversation view against live Gmail.

## Update 2026-11-10: customer-only inbox (migration 0041)

- Only mail that looks like a customer is stored. Ads, newsletters, sign-in/automated mail and Gmail
  promotions/social/updates are dropped on arrival (they remain in Gmail). The "Ads & alerts" tab is gone.
- `email_skipped` remembers dropped ids for 7 days so the hourly re-check does not fetch them again.
- Migration 0041 deletes the already stored non-customer mail (and their alert rows) and seeds that ledger.
- "Not a customer" on a stored email now removes the CRM copy (`DELETE /api/email/messages/:id`).
- Website contact-form mail (`COREVITY inquiry: ...`, sent from our own domain) is always kept, shown under
  the visitor's Reply-To identity, found by its own hourly search and accepted even when Gmail labels it
  INBOX+SENT. `gmail_sync_log.dropped` and the `reasons` field of the `gmail_sync` log line show what was dropped and why.

## Follow-up 2026-11-29: automatic sync once a day (4414821)

User requested "Commit and deploy" to cut server load.

- `maintainGmail` (sync, reclassify, LINE email alerts, health, cleanup) runs on the first cron tick at
  or after 08:00 Asia/Bangkok each day; other 5-minute ticks do no Gmail work. Catch-up: if a run uses
  ~all of its 35-call budget or the backfill is unfinished, later ticks continue until done. State in
  `settings` key `gmail_sync_schedule` (`{lastDailyDate, catchUp}`). Manual "Check now" unchanged.
  Inbox page and email badge poll every 5 minutes (was 60 s / 30 s). Other cron jobs unchanged.
- Consequence: new customer email and its LINE alert arrive at 08:00 (or on "Check now").
- Checks: `npm run check`, 231 tests (schedule decision, catch-up, no Gmail calls between daily runs).
- Worker `974bbb66` → `9e3d5dfe-d686-4343-91bc-d4142f3fd6c3`; no migration, secret or var changes.
- Verified live: custom domain serves `index-Bzhrdtnt.js` (matches `dist/client`); first tick after
  deploy (16:25 UTC) ran the day's sync and wrote `{"lastDailyDate":"2026-11-29","catchUp":false}`;
  the 16:30 tick logged no Gmail sync.
