-- Commission note: one per paid (PAYMENT_COMPLETE) invoice. The editable figures
-- are kept in `data` (JSON); profit_minor and commission_minor are the computed
-- (or manually overridden) results used by lists and reports.
CREATE TABLE commission_notes (
  id TEXT PRIMARY KEY,
  note_number TEXT NOT NULL UNIQUE,
  invoice_id TEXT NOT NULL UNIQUE REFERENCES invoices(id),
  data TEXT NOT NULL,
  profit_minor INTEGER NOT NULL,
  commission_minor INTEGER NOT NULL,
  edited INTEGER NOT NULL DEFAULT 0 CHECK(edited IN (0,1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL DEFAULT ''
);
