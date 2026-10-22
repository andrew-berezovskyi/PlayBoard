CREATE TABLE saved_matches (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  match_id uuid NOT NULL,
  game text NOT NULL CHECK (game IN ('chess','checkers','wayline')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,match_id)
);
CREATE INDEX saved_matches_match_idx ON saved_matches(match_id);
CREATE INDEX chess_finished_retention_idx ON chess_matches(updated_at) WHERE status='finished';
CREATE INDEX board_finished_retention_idx ON board_matches(updated_at) WHERE status='finished';
