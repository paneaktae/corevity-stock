# Transfer slip with salesperson payments — deployment 2026-12-21

- Feature: recording a payment can attach one slip picture; it is converted to JPEG, stored in R2 and sent in the salesperson's LINE message. The result message no longer disappears after payment.
- Access: in the app, administrator and the paid salesperson only. For LINE, an unauthenticated link `/api/commission-slip/<256-bit token>.jpg` that expires after 30 days and is removed when the payment is undone. Anyone holding the link can view the slip until then (approved by the administrator).
- Commit: `e0d2d94`
- Migration `0070_commission_payout_slips.sql` applied to production D1.
- Backup before migration: `~/corevity-backups/corevity-before-0070-2026-12-21.sql` (outside the repo).
- Worker version: `6bdedb9c-8ba6-4ab9-99da-0044f68eb0ba`; site 200, unknown slip token 404, `/api/commissions` without sign-in 401. For about a minute after deploy some requests still reached the previous version.
- Not checked: no real slip or LINE message was sent on production.
