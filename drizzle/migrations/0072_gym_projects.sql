ALTER TABLE space_layouts ADD COLUMN project TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(project));
ALTER TABLE space_layouts ADD COLUMN project_version INTEGER NOT NULL DEFAULT 0;
