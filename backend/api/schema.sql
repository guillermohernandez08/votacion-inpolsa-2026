CREATE TABLE IF NOT EXISTS votes (
  id BIGSERIAL PRIMARY KEY,
  election_id TEXT NOT NULL,
  mesa_id TEXT NOT NULL,
  dispositivo_id TEXT NOT NULL,
  vote_uuid UUID NOT NULL,
  codigo TEXT NOT NULL,
  curso TEXT,
  personero_id TEXT NOT NULL,
  contralor_id TEXT NOT NULL,
  ts TIMESTAMPTZ NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_votes_vote_uuid
  ON votes (vote_uuid);

CREATE UNIQUE INDEX IF NOT EXISTS ux_votes_election_codigo
  ON votes (election_id, codigo);

CREATE INDEX IF NOT EXISTS ix_votes_election_mesa
  ON votes (election_id, mesa_id);

CREATE TABLE IF NOT EXISTS sync_logs (
  id BIGSERIAL PRIMARY KEY,
  election_id TEXT NOT NULL,
  mesa_id TEXT NOT NULL,
  dispositivo_id TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL,
  received INT NOT NULL,
  inserted INT NOT NULL,
  duplicates INT NOT NULL,
  invalid INT NOT NULL
);
