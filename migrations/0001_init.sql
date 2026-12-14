-- Routy Order Portal — initial schema (D1 / SQLite)

CREATE TABLE users (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  company_name TEXT,
  contact_name TEXT,
  phone TEXT,
  country TEXT,
  shipping_address TEXT,
  tax_id TEXT,
  must_change_password INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE design_packages (
  id TEXT PRIMARY KEY NOT NULL,
  customer_id TEXT NOT NULL REFERENCES users(id),
  style_name TEXT NOT NULL,
  client_style_no TEXT,
  category TEXT,
  gender TEXT,
  colors TEXT,
  size_range TEXT,
  fabric TEXT,
  need_sample INTEGER NOT NULL DEFAULT 0,
  est_production_qty INTEGER,
  target_delivery TEXT,
  tech_specs TEXT,
  packaging TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'submitted',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_designs_customer ON design_packages(customer_id);

CREATE TABLE design_attachments (
  id TEXT PRIMARY KEY NOT NULL,
  design_id TEXT NOT NULL REFERENCES design_packages(id) ON DELETE CASCADE,
  r2_key TEXT NOT NULL,
  filename TEXT NOT NULL,
  mime TEXT,
  size INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE sample_orders (
  id TEXT PRIMARY KEY NOT NULL,
  customer_id TEXT NOT NULL REFERENCES users(id),
  design_id TEXT REFERENCES design_packages(id),
  unit_price_usd REAL NOT NULL DEFAULT 45,
  qty INTEGER NOT NULL DEFAULT 0,
  amount_usd REAL NOT NULL DEFAULT 0,
  pay_currency TEXT NOT NULL DEFAULT 'USD',
  fx_rate REAL NOT NULL DEFAULT 1,
  amount_pay_currency REAL NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'awaiting_payment',
  status TEXT NOT NULL DEFAULT 'awaiting_payment',
  paypal_order_id TEXT,
  internal_note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_samples_customer ON sample_orders(customer_id);
CREATE INDEX idx_samples_design ON sample_orders(design_id);

CREATE TABLE sample_order_lines (
  id TEXT PRIMARY KEY NOT NULL,
  sample_order_id TEXT NOT NULL REFERENCES sample_orders(id) ON DELETE CASCADE,
  size TEXT,
  color TEXT,
  qty INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE quotes (
  id TEXT PRIMARY KEY NOT NULL,
  quote_no TEXT NOT NULL UNIQUE,
  customer_id TEXT NOT NULL REFERENCES users(id),
  design_id TEXT REFERENCES design_packages(id),
  sample_order_id TEXT REFERENCES sample_orders(id),
  currency TEXT NOT NULL DEFAULT 'USD',
  valid_until TEXT,
  payment_terms TEXT,
  lead_time TEXT,
  incoterms TEXT,
  notes TEXT,
  internal_notes TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  accepted_at TEXT,
  accepted_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_quotes_customer ON quotes(customer_id);

CREATE TABLE quote_lines (
  id TEXT PRIMARY KEY NOT NULL,
  quote_id TEXT NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  line_type TEXT NOT NULL DEFAULT 'other',
  description TEXT NOT NULL,
  qty REAL NOT NULL DEFAULT 1,
  unit TEXT NOT NULL DEFAULT 'pcs',
  unit_price REAL NOT NULL DEFAULT 0,
  include_in_tier INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE quote_tiers (
  id TEXT PRIMARY KEY NOT NULL,
  quote_id TEXT NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  min_qty INTEGER NOT NULL,
  max_qty INTEGER,
  unit_price REAL NOT NULL
);

CREATE TABLE payment_links (
  id TEXT PRIMARY KEY NOT NULL,
  token TEXT NOT NULL UNIQUE,
  customer_id TEXT NOT NULL REFERENCES users(id),
  quote_id TEXT REFERENCES quotes(id),
  description TEXT,
  amount_usd REAL,
  amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  fx_rate REAL,
  status TEXT NOT NULL DEFAULT 'pending',
  paypal_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  paid_at TEXT
);

CREATE INDEX idx_payment_links_token ON payment_links(token);

CREATE TABLE shipments (
  id TEXT PRIMARY KEY NOT NULL,
  shipment_no TEXT NOT NULL UNIQUE,
  customer_id TEXT NOT NULL REFERENCES users(id),
  carrier TEXT,
  tracking_no TEXT,
  shipped_at TEXT,
  content_summary TEXT,
  ship_to TEXT,
  status TEXT NOT NULL DEFAULT 'preparing',
  internal_note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_shipments_customer ON shipments(customer_id);

CREATE TABLE shipment_sample_links (
  shipment_id TEXT NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  sample_order_id TEXT NOT NULL REFERENCES sample_orders(id) ON DELETE CASCADE,
  PRIMARY KEY (shipment_id, sample_order_id)
);

CREATE TABLE shipment_attachments (
  id TEXT PRIMARY KEY NOT NULL,
  shipment_id TEXT NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  r2_key TEXT NOT NULL,
  filename TEXT NOT NULL,
  mime TEXT,
  size INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE bank_accounts (
  id TEXT PRIMARY KEY NOT NULL,
  account_name TEXT NOT NULL,
  bank_name TEXT NOT NULL,
  account_number TEXT NOT NULL,
  swift_bic TEXT,
  bank_address TEXT,
  currency TEXT NOT NULL DEFAULT 'USD',
  notes TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE fx_rates (
  id TEXT PRIMARY KEY NOT NULL,
  base_currency TEXT NOT NULL DEFAULT 'USD',
  quote_currency TEXT NOT NULL,
  rate REAL NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by TEXT,
  UNIQUE (base_currency, quote_currency)
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Seed defaults
INSERT INTO settings (key, value) VALUES
  ('sample_unit_price_usd', '45'),
  ('portal_domain', 'order.routy.vip'),
  ('notify_email', 'info@routy.vip'),
  ('company_name', 'Routy');

INSERT INTO fx_rates (id, base_currency, quote_currency, rate) VALUES
  ('fx_usd_usd', 'USD', 'USD', 1),
  ('fx_usd_eur', 'USD', 'EUR', 0.92),
  ('fx_usd_gbp', 'USD', 'GBP', 0.79);
