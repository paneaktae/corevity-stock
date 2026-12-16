-- SWIFT/BIC of a bank account, printed with the payment information.
ALTER TABLE bank_accounts ADD COLUMN swift_code TEXT NOT NULL DEFAULT '';
