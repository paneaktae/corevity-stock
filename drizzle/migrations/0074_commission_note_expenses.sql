-- Unpaid company expenses taken off a note's final commission. An expense belongs to one note at most.
-- amount_minor is the expense's THB amount, which stays fixed while it is selected.
CREATE TABLE commission_note_expenses (
  expense_id TEXT PRIMARY KEY REFERENCES expenses(id),
  note_id TEXT NOT NULL REFERENCES commission_notes(id),
  amount_minor INTEGER NOT NULL CHECK(amount_minor > 0),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX commission_note_expenses_note_idx ON commission_note_expenses(note_id);
-- The note whose commission paid the expense; NULL = an ordinary payment.
ALTER TABLE expense_payments ADD COLUMN commission_note_id TEXT REFERENCES commission_notes(id);
CREATE INDEX expense_payments_note_idx ON expense_payments(commission_note_id) WHERE commission_note_id IS NOT NULL;
-- Only unpaid expenses, only before the commission is received, never more than the commission.
CREATE TRIGGER commission_note_expenses_add BEFORE INSERT ON commission_note_expenses BEGIN
  SELECT RAISE(ABORT, 'Commission already received') WHERE (SELECT received_date FROM commission_notes WHERE id = NEW.note_id) IS NOT NULL;
  SELECT RAISE(ABORT, 'Expense is not unpaid') WHERE EXISTS(SELECT 1 FROM expenses WHERE id = NEW.expense_id AND voided_at IS NOT NULL) OR EXISTS(SELECT 1 FROM expense_payments WHERE expense_id = NEW.expense_id);
  SELECT RAISE(ABORT, 'Expenses exceed the commission') WHERE NEW.amount_minor + COALESCE((SELECT SUM(amount_minor) FROM commission_note_expenses WHERE note_id = NEW.note_id), 0) > (SELECT commission_minor FROM commission_notes WHERE id = NEW.note_id);
END;
CREATE TRIGGER commission_note_expenses_remove BEFORE DELETE ON commission_note_expenses
WHEN (SELECT received_date FROM commission_notes WHERE id = OLD.note_id) IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'Commission already received'); END;
CREATE TRIGGER commission_notes_cover_expenses BEFORE UPDATE OF commission_minor ON commission_notes
WHEN NEW.commission_minor < COALESCE((SELECT SUM(amount_minor) FROM commission_note_expenses WHERE note_id = NEW.id), 0)
BEGIN SELECT RAISE(ABORT, 'Expenses exceed the commission'); END;
-- A selected expense is paid only through its note, and keeps its amount until it is taken off.
CREATE TRIGGER expense_payments_selected BEFORE INSERT ON expense_payments
WHEN EXISTS(SELECT 1 FROM commission_note_expenses WHERE expense_id = NEW.expense_id AND note_id IS NOT NEW.commission_note_id)
BEGIN SELECT RAISE(ABORT, 'Expense is on a commission note'); END;
CREATE TRIGGER expenses_selected BEFORE UPDATE OF amount_minor, converted_thb_minor, currency, voided_at ON expenses
WHEN EXISTS(SELECT 1 FROM commission_note_expenses WHERE expense_id = NEW.id)
  AND (NEW.amount_minor <> OLD.amount_minor OR NEW.converted_thb_minor <> OLD.converted_thb_minor OR NEW.currency <> OLD.currency OR NEW.voided_at IS NOT OLD.voided_at)
BEGIN SELECT RAISE(ABORT, 'Expense is on a commission note'); END;
