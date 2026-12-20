# Deposit band in the amber warning tone — production deployment 2026-12-20

User asked for the warning tone, saw it locally, then approved deploy. No migration, no D1 backup needed
(display only). Replaces the teal from `d1382cf9`.

- Commit: `89cf0e4` on `main`. Checks: types, TypeScript, lint, 309 tests.
- Change: the "Deposit due (x%)" band under a quotation's totals uses the app's amber warning tone (bar
  `#e0a21a`, text `#8a5a00`; lighter in dark mode). HTML print, React PDF, detail page and form summary.
- Management Worker `fitness-equipment-manager`: `d1382cf9` → `e1fb6150-2e7d-4ba9-bf20-1fda1d269baf`.
- Verified: site returns 200. Not signed in on production; print and PDF colours were not opened.
