-- Withholding tax (default 3%) shown on quotations and invoices. It is taken from
-- the amount before VAT and reduces what the customer pays (net payable); the
-- grand total itself does not change.
ALTER TABLE quotations ADD COLUMN wht_enabled INTEGER NOT NULL DEFAULT 0 CHECK(wht_enabled IN (0,1));
ALTER TABLE quotations ADD COLUMN wht_rate_bps INTEGER NOT NULL DEFAULT 300;
ALTER TABLE quotations ADD COLUMN wht_minor INTEGER NOT NULL DEFAULT 0;
ALTER TABLE invoices ADD COLUMN wht_enabled INTEGER NOT NULL DEFAULT 0 CHECK(wht_enabled IN (0,1));
ALTER TABLE invoices ADD COLUMN wht_rate_bps INTEGER NOT NULL DEFAULT 300;
ALTER TABLE invoices ADD COLUMN wht_minor INTEGER NOT NULL DEFAULT 0;
