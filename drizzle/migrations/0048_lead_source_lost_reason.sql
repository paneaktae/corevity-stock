-- Where a lead came from, and why a lost lead was lost.
-- Empty string means "not recorded" (existing leads, except Meta ones below).

ALTER TABLE leads ADD COLUMN source TEXT NOT NULL DEFAULT '' CHECK(source IN ('','FACEBOOK','MESSENGER','LINE','WEBSITE','EMAIL','PHONE','WALK_IN','REFERRAL','OTHER'));
ALTER TABLE leads ADD COLUMN lost_reason TEXT NOT NULL DEFAULT '' CHECK(lost_reason IN ('','PRICE','CONDITION','COMPETITOR','NO_BUDGET','NO_RESPONSE','TIMING','NOT_AVAILABLE','OTHER'));
ALTER TABLE leads ADD COLUMN lost_note TEXT NOT NULL DEFAULT '';

-- Leads created from Messenger or Facebook Lead Ads already record their origin.
UPDATE leads SET source='MESSENGER' WHERE id IN (SELECT lead_id FROM meta_lead_links);
UPDATE leads SET source='FACEBOOK' WHERE source='' AND id IN (SELECT lead_id FROM meta_lead_sync_events WHERE lead_id IS NOT NULL);

CREATE INDEX leads_source_idx ON leads(source, status);

-- Open invoices by due date, for overdue and due-soon reminders.
CREATE INDEX invoices_open_due_idx ON invoices(due_date) WHERE status IN ('ISSUED','DEPOSIT_COMPLETE');
