-- Per-quotation option to print the bank account name and number (from
-- Settings) on the quotation. Off by default; invoices always print them.
ALTER TABLE quotations ADD COLUMN show_bank_account INTEGER NOT NULL DEFAULT 0 CHECK(show_bank_account IN (0,1));
