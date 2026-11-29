-- Payment slips and other evidence attached to an invoice (max 5 per invoice).
CREATE TABLE invoice_attachments (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  r2_key TEXT NOT NULL UNIQUE,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK(mime_type IN ('image/jpeg','image/png','image/webp','application/pdf')),
  file_size INTEGER NOT NULL CHECK(file_size > 0 AND file_size <= 10485760),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX invoice_attachments_invoice_idx ON invoice_attachments(invoice_id, created_at);
CREATE TRIGGER invoice_attachments_limit BEFORE INSERT ON invoice_attachments
WHEN (SELECT COUNT(*) FROM invoice_attachments WHERE invoice_id = NEW.invoice_id) >= 5
BEGIN SELECT RAISE(ABORT, 'Invoice attachment limit reached'); END;
