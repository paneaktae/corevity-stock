-- Whether the commission of a note has been received, and when (Bangkok date).
ALTER TABLE commission_notes ADD COLUMN received_date TEXT CHECK(received_date IS NULL OR received_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]');
ALTER TABLE commission_notes ADD COLUMN received_by TEXT NOT NULL DEFAULT '';
