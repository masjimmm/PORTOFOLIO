CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  buyer_email TEXT NOT NULL,
  amount_idr INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'failed', 'expired')),
  access_until TEXT,
  created_at TEXT NOT NULL,
  paid_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_orders_buyer_email ON orders (buyer_email);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status);
