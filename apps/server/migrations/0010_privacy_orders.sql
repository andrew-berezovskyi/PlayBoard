ALTER TABLE users ADD COLUMN privacy_version text;
ALTER TABLE users ADD COLUMN privacy_accepted_at timestamptz;

CREATE TABLE shop_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  items jsonb NOT NULL,
  city text NOT NULL,
  branch integer NOT NULL,
  subtotal integer NOT NULL CHECK (subtotal > 0),
  shipping integer NOT NULL CHECK (shipping >= 0),
  status text NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'processing', 'completed', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, request_id)
);
CREATE INDEX shop_orders_owner_created ON shop_orders(user_id, created_at DESC);
CREATE TABLE shop_order_events (
  order_id uuid NOT NULL REFERENCES shop_orders(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  before_status text NOT NULL,
  after_status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
