# Deposit band in teal — production deployment 2026-12-20

User asked for a colour different from net payable, saw it locally, then approved deploy.
No migration, no D1 backup needed (display only).

- Commit: `8beed96` on `main`. Checks: types, TypeScript, lint, 309 tests.
- Change: the "Deposit due (x%)" band under a quotation's totals uses a teal accent (bar `#14a37f`, text
  `#0b7a5c`; lighter in dark mode) instead of the blue used for Net payable. HTML print, React PDF, detail page
  and form summary.
- Management Worker `fitness-equipment-manager`: `a9fe5268` → `d1382cf9-fb50-4119-bcca-e982d96e1825`.
- Verified: site returns 200. Not signed in on production; print and PDF colours were not opened.
