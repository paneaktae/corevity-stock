# Invoice deposit edit/remove + status relabel — production deployment 2026-12-18

User saw the UI locally, then approved deploy. No migration, no D1 backup needed (no schema change).

- Commit: `4b85461` on `main`. Checks: types, TypeScript, lint, 303 tests.
- Change: `PATCH` / `DELETE /api/invoices/:id/deposits/:depositId` while the invoice is deposit complete.
  Total stays within the net payable; the last remaining deposit cannot be removed (409). The running total in
  `invoices.deposit_minor` and the installment row change together or not at all. Edits and removals are logged
  in activities. The invoice page has edit and remove buttons per deposit.
- Thai status label `DEPOSIT_COMPLETE` is now "รับมัดจำแล้ว" (was "มัดจำครบ"), with the related button,
  confirm text and hint reworded. English labels unchanged.
- Management Worker `fitness-equipment-manager`: `a3e2058d` → `e6986c84-6df1-4c94-862d-25c8b182bc84`.
- Verified: site returns 200. Not signed in on production, so the new buttons were not clicked there.
