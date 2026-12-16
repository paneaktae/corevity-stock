# English term fallback and warranty styling — production deployment 2026-12-16

User saw screenshots, then approved deploy. No migration.

- Commit: `8fcf065` on `main`. Checks: types, TypeScript, lint, 268 tests.
- Change: a quotation or invoice with no stored English payment or delivery term now uses the Settings
  English default while its Thai term is still the default; the warranty exclusion heading has the same
  orange band as the box header, and the form preview and Settings cards show bullets too.
- Management Worker `fitness-equipment-manager`: `1ac5a855` → `664920ad-5b3c-482d-ac52-cadbdf906291`.
  Catalog Worker unchanged.
- Verified live: version 664920ad at 100%; the site serves `index-BcdOqdJi.js` and `index-B9KciFu6.css`.
  Not signed in on production.
- Note: `QT-2026-0001` has its own Thai payment term (30% deposit) and no English; add it in the draft.
