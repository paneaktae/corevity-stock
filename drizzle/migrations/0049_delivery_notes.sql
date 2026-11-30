-- Delivery notes issued from invoices whose deposit or full payment is complete.
-- Each invoice line can be on at most one delivery note that is not cancelled,
-- so an order can be delivered in several trips without delivering a line twice
-- (delivery_note_items.active is 1 while its delivery note is not cancelled).

CREATE TABLE delivery_note_sequences (
  year INTEGER PRIMARY KEY,
  last_number INTEGER NOT NULL CHECK(last_number > 0)
);

CREATE TABLE delivery_notes (
  id TEXT PRIMARY KEY,
  delivery_number TEXT NOT NULL UNIQUE,
  invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK(status IN ('SCHEDULED','OUT_FOR_DELIVERY','DELIVERED','CANCELLED')),
  delivery_date TEXT NOT NULL CHECK(delivery_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  time_slot TEXT NOT NULL DEFAULT '' CHECK(length(time_slot) <= 60),
  customer_snapshot TEXT NOT NULL CHECK(json_valid(customer_snapshot)),
  recipient_name TEXT NOT NULL DEFAULT '' CHECK(length(recipient_name) <= 200),
  recipient_phone TEXT NOT NULL DEFAULT '' CHECK(length(recipient_phone) <= 60),
  delivery_address TEXT NOT NULL DEFAULT '' CHECK(length(delivery_address) <= 2000),
  map_url TEXT NOT NULL DEFAULT '' CHECK(length(map_url) <= 1000),
  installation_required INTEGER NOT NULL DEFAULT 0 CHECK(installation_required IN (0,1)),
  delivery_team TEXT NOT NULL DEFAULT '' CHECK(length(delivery_team) <= 300),
  currency TEXT NOT NULL DEFAULT 'THB' CHECK(currency IN ('THB','USD')),
  collect_on_delivery_minor INTEGER NOT NULL DEFAULT 0 CHECK(collect_on_delivery_minor >= 0),
  notes TEXT NOT NULL DEFAULT '' CHECK(length(notes) <= 4000),
  received_by TEXT NOT NULL DEFAULT '' CHECK(length(received_by) <= 200),
  completion_notes TEXT NOT NULL DEFAULT '' CHECK(length(completion_notes) <= 4000),
  delivered_at TEXT,
  cancelled_at TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK(status <> 'DELIVERED' OR (delivered_at IS NOT NULL AND length(trim(received_by)) > 0))
);
CREATE INDEX delivery_notes_status_date_idx ON delivery_notes(status, delivery_date);
CREATE INDEX delivery_notes_invoice_idx ON delivery_notes(invoice_id);
CREATE INDEX delivery_notes_customer_idx ON delivery_notes(customer_id, delivery_date DESC);

CREATE TABLE delivery_note_items (
  id TEXT PRIMARY KEY,
  delivery_note_id TEXT NOT NULL REFERENCES delivery_notes(id) ON DELETE CASCADE,
  invoice_item_id TEXT NOT NULL REFERENCES invoice_items(id) ON DELETE RESTRICT,
  product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
  product_name_snapshot TEXT NOT NULL,
  specification_snapshot TEXT NOT NULL DEFAULT '',
  sku_snapshot TEXT NOT NULL DEFAULT '',
  serial_number_snapshot TEXT NOT NULL DEFAULT '',
  quantity INTEGER NOT NULL CHECK(quantity > 0),
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1))
);
CREATE INDEX delivery_note_items_note_idx ON delivery_note_items(delivery_note_id, sort_order);
CREATE UNIQUE INDEX delivery_note_items_active_line_idx ON delivery_note_items(invoice_item_id) WHERE active = 1;
