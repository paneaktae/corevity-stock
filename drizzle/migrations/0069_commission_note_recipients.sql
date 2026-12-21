-- Salespeople left out of one commission note (JSON array of emails); everyone else shares it.
ALTER TABLE commission_notes ADD COLUMN excluded_sales TEXT NOT NULL DEFAULT '[]';
