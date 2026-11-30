-- Gym space designs can have several floors.
-- Each floor (in the floors JSON array) has its own id, name, room size (cm) and placed machines.
-- The walking-space clearance stays per design. Existing designs become a single "Floor 1".

CREATE TABLE space_layouts_new (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 80),
  customer_name TEXT NOT NULL DEFAULT '' CHECK(length(customer_name) <= 120),
  clearance_cm INTEGER NOT NULL DEFAULT 60 CHECK(clearance_cm BETWEEN 0 AND 200),
  floors TEXT NOT NULL CHECK(json_valid(floors) AND json_type(floors) = 'array' AND json_array_length(floors) BETWEEN 1 AND 20),
  version INTEGER NOT NULL DEFAULT 1 CHECK(version >= 1),
  created_by TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

INSERT INTO space_layouts_new (id, name, customer_name, clearance_cm, floors, version, created_by, updated_by, created_at, updated_at)
SELECT id, name, customer_name, clearance_cm,
  json_array(json_object('id', 'floor-1', 'name', 'Floor 1', 'roomW', room_width_cm, 'roomD', room_depth_cm, 'items', json(items))),
  version, created_by, updated_by, created_at, updated_at
FROM space_layouts;

DROP TABLE space_layouts;
ALTER TABLE space_layouts_new RENAME TO space_layouts;
CREATE INDEX space_layouts_updated_idx ON space_layouts(updated_at DESC);
