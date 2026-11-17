ALTER TABLE shop_orders
  ADD COLUMN city_ref text,
  ADD COLUMN branch_ref text,
  ADD COLUMN branch_label text,
  ADD COLUMN recipient_name text,
  ADD COLUMN recipient_phone text,
  ADD COLUMN paid_at timestamptz,
  ADD COLUMN payment_checked_at timestamptz;
