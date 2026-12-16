# Old free-text warranty removed — production deployment 2026-12-16

User approved deploy. No migration.

- Commit: `96d1f4e` on `main`. Checks: types, TypeScript, lint, 267 tests.
- Change: the free-text warranty fields are gone from Settings and from the quotation and invoice forms;
  warranty comes from warranty sets. Documents without a set still print their stored old text (they were
  issued with it); choosing a set, or saving a draft again, drops it. At deploy time the latest backup
  held old text on 6 quotations and 2 invoices.
- Management Worker `fitness-equipment-manager`: `3c3e29b9` → `09c224a2-a44d-40ee-bc3a-12991fb3427d`.
  Catalog Worker unchanged.
- Verified live: version 09c224a2 at 100%; the site serves `index-Bgvyo_mo.js` and `index-B4hAZhMG.css`.
  Not signed in on production.
