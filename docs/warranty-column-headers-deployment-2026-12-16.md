# Warranty box column headers — production deployment 2026-12-16

User asked for the headers, saw a screenshot, then approved deploy. No migration.

- Commit: `d7a3ffe` on `main`. Checks: types, TypeScript, lint, 276 tests.
- Change: the warranty list on pages, form preview and printed documents has a header row
  รายละเอียด | ระยะเวลา (Details | Duration).
- Management Worker `fitness-equipment-manager`: `950be315` → `8be4ba2a-43a7-4b5c-8917-6e2d90828bb3`.
  Catalog Worker unchanged.
- Verified live: version 8be4ba2a at 100%; the site serves `index-B_R6BPzB.js`. Not signed in on production.
