-- Job title shown on the team list. Access rights come from AUTH_ADMIN_EMAIL, not from this.
ALTER TABLE salespeople ADD COLUMN job_title TEXT NOT NULL DEFAULT '';
