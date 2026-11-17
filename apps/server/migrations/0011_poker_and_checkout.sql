CREATE TABLE poker_rooms (
  code text PRIMARY KEY CHECK (code ~ '^[a-f0-9]{24}$'),
  room jsonb NOT NULL,
  host_identity text NOT NULL,
  guest_identity text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX poker_rooms_host ON poker_rooms(host_identity, updated_at DESC);
CREATE INDEX poker_rooms_guest ON poker_rooms(guest_identity, updated_at DESC);

ALTER TABLE shop_orders ADD COLUMN receipt_claimed_at timestamptz;
ALTER TABLE shop_orders ADD COLUMN payment_status text NOT NULL DEFAULT 'none'
  CHECK (payment_status IN ('none', 'pending', 'verified'));
