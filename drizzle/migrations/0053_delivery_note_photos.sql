-- Proof-of-delivery photos attached to a delivery note (max 10 per note).
CREATE TABLE delivery_note_photos (
  id TEXT PRIMARY KEY,
  delivery_note_id TEXT NOT NULL REFERENCES delivery_notes(id) ON DELETE CASCADE,
  r2_key TEXT NOT NULL UNIQUE,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK(mime_type IN ('image/jpeg','image/png','image/webp')),
  file_size INTEGER NOT NULL CHECK(file_size > 0 AND file_size <= 10485760),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX delivery_note_photos_note_idx ON delivery_note_photos(delivery_note_id, created_at);
CREATE TRIGGER delivery_note_photos_limit BEFORE INSERT ON delivery_note_photos
WHEN (SELECT COUNT(*) FROM delivery_note_photos WHERE delivery_note_id = NEW.delivery_note_id) >= 10
BEGIN SELECT RAISE(ABORT, 'Delivery photo limit reached'); END;
