-- Gym space designer layouts, shared by the whole team.
-- Lengths are whole centimetres. items is a JSON array of placed machines.
-- version increases on every save so two people editing the same layout
-- cannot silently overwrite each other (saves send the version they started from).

CREATE TABLE space_layouts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 80),
  customer_name TEXT NOT NULL DEFAULT '' CHECK(length(customer_name) <= 120),
  room_width_cm INTEGER NOT NULL CHECK(room_width_cm BETWEEN 100 AND 6000),
  room_depth_cm INTEGER NOT NULL CHECK(room_depth_cm BETWEEN 100 AND 6000),
  clearance_cm INTEGER NOT NULL DEFAULT 60 CHECK(clearance_cm BETWEEN 0 AND 200),
  items TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(items) AND json_type(items) = 'array'),
  version INTEGER NOT NULL DEFAULT 1 CHECK(version >= 1),
  created_by TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX space_layouts_updated_idx ON space_layouts(updated_at DESC);
