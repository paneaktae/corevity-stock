-- Paid invoices that had deposits: record what was left as received on the Bangkok day they
-- were marked paid, as the app now does itself, and bring the running total in line.
INSERT INTO invoice_deposits(id, invoice_id, amount_minor, received_date, note, created_by, created_at)
SELECT 'rest-' || i.id, i.id, i.grand_total_minor - i.wht_minor - i.deposit_minor, date(h.created_at, '+7 hours'), 'Remaining balance, recorded when marked paid', h.changed_by, h.created_at
FROM invoices i JOIN invoice_status_history h ON h.invoice_id = i.id AND h.to_status = 'PAYMENT_COMPLETE'
WHERE i.status = 'PAYMENT_COMPLETE' AND i.grand_total_minor - i.wht_minor > i.deposit_minor
  AND i.deposit_minor = (SELECT SUM(d.amount_minor) FROM invoice_deposits d WHERE d.invoice_id = i.id);
UPDATE invoices SET deposit_minor = grand_total_minor - wht_minor
WHERE id IN (SELECT invoice_id FROM invoice_deposits WHERE id = 'rest-' || invoice_id);
