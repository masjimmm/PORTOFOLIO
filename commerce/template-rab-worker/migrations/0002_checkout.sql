-- Perluas pesanan untuk checkout Midtrans otomatis.
-- Tabel dibuat ulang agar status refunded/chargeback dapat dicatat dan
-- akses dapat dicabut. Data pesanan lama dipertahankan.
CREATE TABLE IF NOT EXISTS orders_new (
  id TEXT PRIMARY KEY,
  buyer_uid TEXT,
  buyer_email TEXT NOT NULL,
  amount_idr INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (
    status IN ('pending', 'paid', 'failed', 'expired', 'refunded')
  ),
  access_until TEXT,
  created_at TEXT NOT NULL,
  paid_at TEXT,
  updated_at TEXT,
  payment_type TEXT,
  transaction_id TEXT,
  snap_redirect_url TEXT,
  failure_reason TEXT
);

INSERT OR IGNORE INTO orders_new (
  id, buyer_email, amount_idr, status, access_until, created_at, paid_at, updated_at
)
SELECT
  id, buyer_email, amount_idr, status, access_until, created_at, paid_at, created_at
FROM orders;

DROP TABLE orders;
ALTER TABLE orders_new RENAME TO orders;

CREATE INDEX IF NOT EXISTS idx_orders_buyer_email ON orders (buyer_email);
CREATE INDEX IF NOT EXISTS idx_orders_buyer_uid ON orders (buyer_uid);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status);
CREATE INDEX IF NOT EXISTS idx_orders_access_until ON orders (access_until);
