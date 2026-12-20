-- Deposit the customer is asked to pay, as a percentage (basis points) of the net payable.
-- The amount is worked out when the quotation is read, so it follows the totals.
ALTER TABLE quotations ADD COLUMN deposit_percent_bps INTEGER NOT NULL DEFAULT 0 CHECK(deposit_percent_bps BETWEEN 0 AND 10000);
