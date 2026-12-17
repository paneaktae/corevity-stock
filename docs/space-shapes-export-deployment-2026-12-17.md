# Gym space designer: rotation, shaped rooms, plan export — production deployment 2026-12-17

User asked for each, saw screenshots, then approved deploy. No D1 migration (floors are JSON).

- Commit: `dd9eefa` on `main`. Checks: types, TypeScript, lint, 300 tests.
- Rotation: items have an optional `facing` (0/90/180/270). Tap a machine in the 3D view to select it and
  turn it (left/right or a direction); the 2D plan shows a front arrow and direction buttons. Old layouts
  without `facing` still open (a turned footprint reads as facing left).
- Shaped rooms: a floor may have an `outline` (corners in cm; roomW/roomD stay the bounding box). Presets
  (L, mirrored L, T, U, cut corner, trapezoid) and a corner editor. Server rejects outlines that do not
  fill the room box or whose walls cross. Area, density, auto plan and the 3D view follow the outline.
- Plan export: A4/A3 landscape top-view sheet with wall dimensions, numbered machines, equipment table,
  scale bar and title block; print/PDF, SVG and PNG (one floor at a time for SVG/PNG).
- Not exercised live: print to PDF and the PNG download were not run in a real browser.
- Management Worker `fitness-equipment-manager`: `3984dab2` → `fa503237-25e6-4584-bb03-955c2fcff66a`.
  Catalog Worker unchanged.
- Verified live: version fa503237 at 100%; the site serves `index-mlZp2JGo.js`. Not signed in on production.
