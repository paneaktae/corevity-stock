-- Several bank accounts to choose from on quotations and invoices.
-- The single account kept in quotation_settings (bank_details, bank_details_en,
-- bank_account_number) becomes the first, default account; those settings
-- columns stay only as a fallback and are no longer edited.
CREATE TABLE bank_accounts (
  id TEXT PRIMARY KEY,
  bank_name TEXT NOT NULL DEFAULT '',
  account_name TEXT NOT NULL DEFAULT '',
  account_name_en TEXT NOT NULL DEFAULT '',
  account_number TEXT NOT NULL DEFAULT '',
  is_default INTEGER NOT NULL DEFAULT 0 CHECK(is_default IN (0,1)),
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK(is_default = 0 OR active = 1)
);
CREATE UNIQUE INDEX bank_accounts_one_default ON bank_accounts(is_default) WHERE is_default = 1;

INSERT INTO bank_accounts(id,bank_name,account_name,account_name_en,account_number,is_default,active,sort_order,created_at,updated_at)
SELECT lower(hex(randomblob(16))),'',bank_details,bank_details_en,bank_account_number,1,1,0,updated_at,updated_at
FROM quotation_settings
WHERE id='default' AND (trim(bank_details)<>'' OR trim(bank_details_en)<>'' OR trim(bank_account_number)<>'');

-- The account is stored when a document is saved (the default when none is chosen).
ALTER TABLE quotations ADD COLUMN bank_account_id TEXT REFERENCES bank_accounts(id);
ALTER TABLE invoices ADD COLUMN bank_account_id TEXT REFERENCES bank_accounts(id);

-- Existing documents keep printing the account they showed until now, even if
-- the default account changes later.
UPDATE invoices SET bank_account_id=(SELECT id FROM bank_accounts WHERE is_default=1);
UPDATE quotations SET bank_account_id=(SELECT id FROM bank_accounts WHERE is_default=1) WHERE show_bank_account=1;
