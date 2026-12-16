-- Reusable warranty sets (each a list of covered part and period). A quotation or
-- invoice keeps its own copy, so editing a set never changes issued documents.
-- exclusions: damage causes the company does not cover.
CREATE TABLE warranty_sets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  items TEXT NOT NULL CHECK(json_valid(items)),
  exclusions TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(exclusions)),
  is_default INTEGER NOT NULL DEFAULT 0 CHECK(is_default IN (0,1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX warranty_sets_one_default ON warranty_sets(is_default) WHERE is_default = 1;
-- JSON of the warranty copied onto the document; empty = none.
ALTER TABLE quotations ADD COLUMN warranty TEXT NOT NULL DEFAULT '';
ALTER TABLE invoices ADD COLUMN warranty TEXT NOT NULL DEFAULT '';
