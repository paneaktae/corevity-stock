ALTER TABLE space_layouts ADD COLUMN budget REAL CHECK(budget IS NULL OR budget >= 0);
