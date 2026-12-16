-- Each salesperson's own signature (PNG data URL), printed on documents they create.
ALTER TABLE salespeople ADD COLUMN signature TEXT NOT NULL DEFAULT '';
