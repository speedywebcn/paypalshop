-- Phase 3: bulk production orders + installments

CREATE TABLE production_orders (
  id TEXT PRIMARY KEY NOT NULL,
  order_no TEXT NOT NULL UNIQUE,
  customer_id TEXT NOT NULL REFERENCES users(id),
  sample_order_id TEXT REFERENCES sample_orders(id),
  quote_id TEXT REFERENCES quotes(id),
  status TEXT NOT NULL DEFAULT 'draft',
  payment_status TEXT NOT NULL DEFAULT 'unpaid',
  total_amount_usd REAL,
  currency TEXT NOT NULL DEFAULT 'USD',
  ship_to TEXT,
  target_delivery TEXT,
  notes TEXT,
  internal_note TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_prod_orders_customer ON production_orders(customer_id);
CREATE INDEX idx_prod_orders_status ON production_orders(status);

CREATE TABLE production_order_styles (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
  style_name TEXT NOT NULL,
  client_style_no TEXT,
  colors_json TEXT NOT NULL DEFAULT '[]',
  sizes_json TEXT NOT NULL DEFAULT '[]',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_prod_styles_order ON production_order_styles(order_id);

CREATE TABLE production_order_style_images (
  id TEXT PRIMARY KEY NOT NULL,
  style_id TEXT NOT NULL REFERENCES production_order_styles(id) ON DELETE CASCADE,
  r2_key TEXT NOT NULL,
  filename TEXT NOT NULL,
  mime TEXT,
  size INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE production_order_qty_lines (
  id TEXT PRIMARY KEY NOT NULL,
  style_id TEXT NOT NULL REFERENCES production_order_styles(id) ON DELETE CASCADE,
  color TEXT NOT NULL,
  size TEXT NOT NULL,
  qty INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_prod_qty_style ON production_order_qty_lines(style_id);

CREATE TABLE production_order_installments (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  label TEXT NOT NULL,
  percent REAL,
  amount_usd REAL NOT NULL DEFAULT 0,
  pay_currency TEXT NOT NULL DEFAULT 'USD',
  fx_rate REAL NOT NULL DEFAULT 1,
  amount_pay REAL NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'awaiting_payment',
  due_date TEXT,
  paid_at TEXT,
  paypal_id TEXT,
  internal_note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_prod_inst_order ON production_order_installments(order_id);

CREATE TABLE shipment_production_links (
  shipment_id TEXT NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  production_order_id TEXT NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
  PRIMARY KEY (shipment_id, production_order_id)
);

INSERT INTO settings (key, value, updated_at)
VALUES (
  'default_installment_template',
  '[{"label":"Deposit","percent":30},{"label":"Balance","percent":70}]',
  datetime('now')
)
ON CONFLICT(key) DO NOTHING;
