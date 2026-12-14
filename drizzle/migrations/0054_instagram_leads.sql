-- Instagram leads: the customer's IG username, plus INSTAGRAM and TIKTOK lead sources.
ALTER TABLE customers ADD COLUMN instagram TEXT NOT NULL DEFAULT '';
CREATE INDEX customers_instagram_idx ON customers(instagram) WHERE instagram <> '';

-- SQLite cannot change a CHECK constraint, so copy leads.source into a new column.
DROP INDEX leads_source_idx;
ALTER TABLE leads RENAME COLUMN source TO source_before_0054;
ALTER TABLE leads ADD COLUMN source TEXT NOT NULL DEFAULT '' CHECK(source IN ('','INSTAGRAM','FACEBOOK','MESSENGER','TIKTOK','LINE','WEBSITE','EMAIL','PHONE','WALK_IN','REFERRAL','OTHER'));
UPDATE leads SET source=source_before_0054;
ALTER TABLE leads DROP COLUMN source_before_0054;
CREATE INDEX leads_source_idx ON leads(source, status);
