-- Transfer slip attached to one salesperson payment. `token` backs the expiring
-- link that LINE loads the picture from; the link stops with expires_at.
CREATE TABLE commission_slips (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  r2_key TEXT NOT NULL UNIQUE,
  preview_key TEXT NOT NULL UNIQUE,
  token TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);
ALTER TABLE commission_payouts ADD COLUMN slip_id TEXT REFERENCES commission_slips(id);
