-- Deposits received on an invoice, one row per installment. invoices.deposit_minor stays
-- as the running total (reports and balances read it); this table is the history behind it.
CREATE TABLE invoice_deposits (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  amount_minor INTEGER NOT NULL CHECK(amount_minor > 0),
  received_date TEXT NOT NULL CHECK(received_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX invoice_deposits_invoice_idx ON invoice_deposits(invoice_id, created_at);

-- Invoices that already recorded a deposit become a single first installment.
INSERT INTO invoice_deposits(id, invoice_id, amount_minor, received_date, note, created_by, created_at)
SELECT 'dep-' || id, id, deposit_minor, substr(updated_at, 1, 10), '', created_by, updated_at
FROM invoices
WHERE status IN ('DEPOSIT_COMPLETE', 'PAYMENT_COMPLETE') AND deposit_minor > 0;
