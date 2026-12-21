-- Each salesperson's share of a commission note's commission (basis points).
ALTER TABLE salespeople ADD COLUMN commission_bps INTEGER NOT NULL DEFAULT 0 CHECK(commission_bps BETWEEN 0 AND 10000);
-- Shares frozen when a note is marked received; NULL = follow the current settings.
ALTER TABLE commission_notes ADD COLUMN shares TEXT;
