# Bank popup, picker and logos — production deployment 2026-12-16

User approved downloading the logos, saw screenshots, then approved deploy. No migration.

- Commit: `c34b62e` on `main`. Checks: types, TypeScript, lint, 262 tests.
- Change: adding and editing a bank account opens a popup; the bank name can be picked from 26 banks in
  `shared/thai-banks.ts` or typed; 19 banks show logos from `public/bank-logos/` (see SOURCE.md there);
  listed banks print in the document's language.
- Management Worker `fitness-equipment-manager`: `b40e4e2a` → `ba7ca703-beee-47f9-8350-5398a27bd82b`.
  Catalog Worker unchanged.
- Verified live: version ba7ca703 at 100%; the site serves `index-DNIXiqEN.js`; `/bank-logos/KBANK.png`
  returns 200 image/png. Not signed in on production.
