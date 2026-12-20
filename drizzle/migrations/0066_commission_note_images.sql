-- Photos attached to a commission note (images only, max 5 per note).
CREATE TABLE commission_note_images (
  id TEXT PRIMARY KEY,
  note_id TEXT NOT NULL REFERENCES commission_notes(id) ON DELETE CASCADE,
  r2_key TEXT NOT NULL UNIQUE,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK(mime_type IN ('image/jpeg','image/png','image/webp')),
  file_size INTEGER NOT NULL CHECK(file_size > 0 AND file_size <= 10485760),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX commission_note_images_note_idx ON commission_note_images(note_id, created_at);
CREATE TRIGGER commission_note_images_limit BEFORE INSERT ON commission_note_images
WHEN (SELECT COUNT(*) FROM commission_note_images WHERE note_id = NEW.note_id) >= 5
BEGIN SELECT RAISE(ABORT, 'Commission note image limit reached'); END;
