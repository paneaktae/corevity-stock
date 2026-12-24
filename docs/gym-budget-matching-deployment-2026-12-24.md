# Gym designer: budget and stock matching — deployment 2026-12-24

- Budget per design, and one button that matches the placed machines with products in stock within that budget (`shared/space-match.ts`).
- Commit: `0d25151`
- Migration `0073_gym_budget.sql` (nullable `space_layouts.budget`) applied to production D1.
- Backup before migration: `~/corevity-backups/corevity-before-0073-2026-12-24.sql` (outside the repo; 98 tables, 215 products, 1 design, same as the live counts).
- Built and deployed from a clean checkout of the commit; type check, lint and 330 tests passed.
- Worker version: `ae0745ff-2804-4f50-bcc7-5372a0223238`
- Checked: site returned 200, live bundle identical to the build, budget panel and project tracking present in the bundle, existing design kept with no budget, API without login returns 401.
- Not checked: production was not logged into / clicked through.
