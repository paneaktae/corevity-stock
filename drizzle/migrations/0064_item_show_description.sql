-- Per-item choice to print or hide the product description on quotations and invoices.
-- Existing items keep printing their description.
ALTER TABLE quotation_items ADD COLUMN show_description INTEGER NOT NULL DEFAULT 1 CHECK(show_description IN (0,1));
ALTER TABLE invoice_items ADD COLUMN show_description INTEGER NOT NULL DEFAULT 1 CHECK(show_description IN (0,1));
