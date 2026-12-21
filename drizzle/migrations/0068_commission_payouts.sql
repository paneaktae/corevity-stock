-- Commission paid out to a salesperson for one commission note.
CREATE TABLE commission_payouts (
  note_id TEXT NOT NULL REFERENCES commission_notes(id),
  email TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK(amount_minor > 0),
  paid_date TEXT NOT NULL CHECK(paid_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (note_id, email)
);
-- A salesperson is paid only from commission the company has received.
CREATE TRIGGER commission_payouts_need_receipt BEFORE INSERT ON commission_payouts
WHEN (SELECT received_date FROM commission_notes WHERE id = NEW.note_id) IS NULL
BEGIN SELECT RAISE(ABORT, 'Commission not received yet'); END;
-- Paid notes keep their receipt and figures until the payments are removed.
CREATE TRIGGER commission_notes_paid_receipt BEFORE UPDATE OF received_date ON commission_notes
WHEN NEW.received_date IS NULL AND EXISTS(SELECT 1 FROM commission_payouts WHERE note_id = OLD.id)
BEGIN SELECT RAISE(ABORT, 'Commission note has sales payments'); END;
CREATE TRIGGER commission_notes_paid_figures BEFORE UPDATE OF data, commission_minor ON commission_notes
WHEN EXISTS(SELECT 1 FROM commission_payouts WHERE note_id = OLD.id)
BEGIN SELECT RAISE(ABORT, 'Commission note has sales payments'); END;
