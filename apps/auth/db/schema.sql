CREATE SCHEMA IF NOT EXISTS mashiro_auth;

CREATE TABLE IF NOT EXISTS mashiro_auth.accounts (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider text NOT NULL,
  subject text NOT NULL,
  name text NOT NULL,
  UNIQUE (provider, subject)
);

ALTER TABLE mashiro_auth.accounts ADD COLUMN IF NOT EXISTS avatar_url text;

CREATE TABLE IF NOT EXISTS mashiro_auth.sessions (
  token_hash text PRIMARY KEY,
  account_id integer NOT NULL REFERENCES mashiro_auth.accounts(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS mashiro_auth.attempts (
  state_hash text PRIMARY KEY,
  provider text NOT NULL,
  verifier text NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS sessions_expiry ON mashiro_auth.sessions (expires_at);
CREATE INDEX IF NOT EXISTS attempts_expiry ON mashiro_auth.attempts (expires_at);
