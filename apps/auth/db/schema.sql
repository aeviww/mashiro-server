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

-- Existing account IDs remain the owners of their profiles and sessions.
ALTER TABLE mashiro_auth.accounts
  ADD COLUMN IF NOT EXISTS owner_id integer REFERENCES mashiro_auth.accounts(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS user_handle uuid NOT NULL DEFAULT gen_random_uuid();
CREATE INDEX IF NOT EXISTS linked_owner ON mashiro_auth.accounts(owner_id);
ALTER TABLE mashiro_auth.sessions
  ADD COLUMN IF NOT EXISTS id uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS device text NOT NULL DEFAULT 'Неизвестное устройство',
  ADD COLUMN IF NOT EXISTS method text;
CREATE UNIQUE INDEX IF NOT EXISTS session_id ON mashiro_auth.sessions(id);
CREATE INDEX IF NOT EXISTS session_account ON mashiro_auth.sessions(account_id);
ALTER TABLE mashiro_auth.attempts ADD COLUMN IF NOT EXISTS link_session text;

CREATE TABLE IF NOT EXISTS mashiro_auth.passkeys (
  id text PRIMARY KEY,
  account_id integer NOT NULL REFERENCES mashiro_auth.accounts(id) ON DELETE CASCADE,
  public_key bytea NOT NULL,
  counter bigint NOT NULL,
  device text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS mashiro_auth.challenges (
  browser_hash text PRIMARY KEY,
  kind text NOT NULL,
  challenge text UNIQUE NOT NULL,
  session_hash text,
  profile jsonb,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '2 minutes'
);
CREATE INDEX IF NOT EXISTS challenge_expiry ON mashiro_auth.challenges(expires_at);

-- A root row can keep the profile and passkeys after its OAuth identity is removed.
ALTER TABLE mashiro_auth.accounts
  ALTER COLUMN subject DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS primary_identity_id integer REFERENCES mashiro_auth.accounts(id) ON DELETE SET NULL;
