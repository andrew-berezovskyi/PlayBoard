ALTER TABLE user_profiles ADD COLUMN country text CHECK (country IS NULL OR country ~ '^[A-Z]{2}$');
CREATE TABLE profile_media (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('avatar','background')),
  version uuid NOT NULL DEFAULT gen_random_uuid(),
  content bytea NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,kind),
  CHECK (octet_length(content) <= CASE WHEN kind='avatar' THEN 70000 ELSE 400000 END)
);
ALTER TABLE sessions ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX sessions_public_id_idx ON sessions(id);
CREATE TABLE auth_throttle (
  subject text PRIMARY KEY,
  started_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL CHECK (attempts > 0)
);
