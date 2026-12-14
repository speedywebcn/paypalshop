-- Phase 3.5: admin payment ledger / 支付管理

CREATE TABLE payment_records (
  id TEXT PRIMARY KEY NOT NULL,
  customer_id TEXT NOT NULL REFERENCES users(id),
  method TEXT NOT NULL,
  payee TEXT NOT NULL,
  description TEXT NOT NULL,
  amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  paid_at TEXT NOT NULL,
  sample_order_id TEXT REFERENCES sample_orders(id),
  quote_id TEXT REFERENCES quotes(id),
  production_order_id TEXT REFERENCES production_orders(id),
  installment_id TEXT REFERENCES production_order_installments(id),
  status TEXT NOT NULL DEFAULT 'recorded',
  void_reason TEXT,
  internal_note TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_payment_records_customer ON payment_records(customer_id);
CREATE INDEX idx_payment_records_paid_at ON payment_records(paid_at);
CREATE INDEX idx_payment_records_status ON payment_records(status);
