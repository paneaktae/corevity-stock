# LINE message when a salesperson is paid — deployment 2026-12-21

- Feature: recording a commission payment sends one LINE message to that salesperson (total, payment date, invoice numbers and amounts; no customer names). The screen reports whether it was sent; the payment is recorded either way.
- Commit: `b92f612`
- No migration or D1 change.
- Worker version: `67d4d7e3-a1b4-489d-a6b7-f16da286ce26`; site returned 200.
- All three salespeople had LINE connected on production at deploy time.
- Not checked: no real LINE message was sent; production was not clicked through.
