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

-- Social profiles. Everything starts closed: a missing row means a private profile
-- that collects nothing. Levels: off < me < friends < public.
CREATE TABLE IF NOT EXISTS mashiro_auth.profiles (
  account_id integer PRIMARY KEY REFERENCES mashiro_auth.accounts(id) ON DELETE CASCADE,
  handle text UNIQUE NOT NULL,
  display_name text,
  bio text NOT NULL DEFAULT '',
  show_avatar boolean NOT NULL DEFAULT false,
  visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'friends', 'public')),
  online text NOT NULL DEFAULT 'off' CHECK (online IN ('off', 'me', 'friends', 'public')),
  listening text NOT NULL DEFAULT 'off' CHECK (listening IN ('off', 'me', 'friends', 'public')),
  history text NOT NULL DEFAULT 'off' CHECK (history IN ('off', 'me', 'friends', 'public')),
  stats text NOT NULL DEFAULT 'off' CHECK (stats IN ('off', 'me', 'friends', 'public')),
  seen_at timestamptz,
  track jsonb,
  track_until timestamptz
);

CREATE TABLE IF NOT EXISTS mashiro_auth.plays (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id integer NOT NULL REFERENCES mashiro_auth.accounts(id) ON DELETE CASCADE,
  track jsonb NOT NULL,
  played_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS plays_account ON mashiro_auth.plays(account_id, id DESC);
CREATE INDEX IF NOT EXISTS plays_age ON mashiro_auth.plays(played_at);

-- Daily totals only: turning statistics on never stores what was played and when.
CREATE TABLE IF NOT EXISTS mashiro_auth.listening_days (
  account_id integer NOT NULL REFERENCES mashiro_auth.accounts(id) ON DELETE CASCADE,
  day date NOT NULL,
  artist text NOT NULL,
  seconds integer NOT NULL,
  plays integer NOT NULL,
  PRIMARY KEY (account_id, day, artist)
);

CREATE TABLE IF NOT EXISTS mashiro_auth.friends (
  requester integer NOT NULL REFERENCES mashiro_auth.accounts(id) ON DELETE CASCADE,
  recipient integer NOT NULL REFERENCES mashiro_auth.accounts(id) ON DELETE CASCADE,
  accepted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (requester, recipient),
  CHECK (requester <> recipient)
);
CREATE UNIQUE INDEX IF NOT EXISTS friends_pair
  ON mashiro_auth.friends (least(requester, recipient), greatest(requester, recipient));

-- Old keys retain app access but only explicitly paired devices can approve browser sign-in.
CREATE TABLE IF NOT EXISTS mashiro_auth.app_tokens (
  token_hash text PRIMARY KEY,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  account_id integer NOT NULL REFERENCES mashiro_auth.accounts(id) ON DELETE CASCADE,
  device text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  used_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS app_token_account ON mashiro_auth.app_tokens(account_id);
ALTER TABLE mashiro_auth.app_tokens ADD COLUMN IF NOT EXISTS desktop_subject text;
ALTER TABLE mashiro_auth.app_tokens ADD COLUMN IF NOT EXISTS login_token_hash text;
CREATE UNIQUE INDEX IF NOT EXISTS app_browser_login_token ON mashiro_auth.app_tokens(login_token_hash)
  WHERE login_token_hash IS NOT NULL;
ALTER TABLE mashiro_auth.sessions ADD COLUMN IF NOT EXISTS app_token_hash text
  REFERENCES mashiro_auth.app_tokens(token_hash) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS session_app_token ON mashiro_auth.sessions(app_token_hash)
  WHERE app_token_hash IS NOT NULL;

-- People who review submitted themes. Filled once from ADMIN_HANDLE, then only by hand.
CREATE TABLE IF NOT EXISTS mashiro_auth.admins (
  account_id integer PRIMARY KEY REFERENCES mashiro_auth.accounts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE mashiro_auth.profiles ADD COLUMN IF NOT EXISTS invites_paused_until timestamptz;
ALTER TABLE mashiro_auth.app_tokens ADD COLUMN IF NOT EXISTS invite_key text;
CREATE INDEX IF NOT EXISTS app_token_invite_key ON mashiro_auth.app_tokens(account_id, invite_key)
  WHERE invite_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS mashiro_auth.room_invites (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  sender_id integer NOT NULL REFERENCES mashiro_auth.accounts(id) ON DELETE CASCADE,
  token_hash text NOT NULL REFERENCES mashiro_auth.app_tokens(token_hash) ON DELETE CASCADE,
  sealed text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '10 minutes',
  PRIMARY KEY (sender_id, token_hash)
);
CREATE UNIQUE INDEX IF NOT EXISTS room_invite_id ON mashiro_auth.room_invites(id);
CREATE INDEX IF NOT EXISTS room_invite_device ON mashiro_auth.room_invites(token_hash);
CREATE INDEX IF NOT EXISTS room_invite_expiry ON mashiro_auth.room_invites(expires_at);

CREATE TABLE IF NOT EXISTS mashiro_auth.invite_mutes (
  account_id integer NOT NULL REFERENCES mashiro_auth.accounts(id) ON DELETE CASCADE,
  sender_id integer NOT NULL REFERENCES mashiro_auth.accounts(id) ON DELETE CASCADE,
  until timestamptz,
  PRIMARY KEY (account_id, sender_id)
);
CREATE INDEX IF NOT EXISTS invite_mute_sender ON mashiro_auth.invite_mutes(sender_id);
