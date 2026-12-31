import { hash, randomToken } from "../tokens.mjs";
import { lockProfile } from "./accounts.mjs";

export const sessionLifetime = 30 * 24 * 60 * 60;

export function deviceName(req) {
  const agent = req.headers["user-agent"] || "";
  const browser = /Edg/.test(agent) ? "Edge" : /Firefox|FxiOS/.test(agent) ? "Firefox"
    : /Chrome|CriOS/.test(agent) ? "Chrome" : /Safari/.test(agent) ? "Safari" : "Браузер";
  const os = /Android|iPhone|iPad|Windows|Macintosh|Linux/.exec(agent)?.[0];
  return os ? browser + " · " + (os === "Macintosh" ? "macOS" : os) : browser;
}

export async function findUser(db, token) {
  if (!token) return null;
  const result = await db.query(`
    SELECT account.id, coalesce(identity.name, account.name) AS name,
      identity.provider, identity.avatar_url AS "avatarUrl", identity.id AS "primaryId"
    FROM mashiro_auth.sessions
    JOIN mashiro_auth.accounts account ON account.id = sessions.account_id
    LEFT JOIN LATERAL (
      SELECT id, name, provider, avatar_url FROM mashiro_auth.accounts
      WHERE (id = account.id OR owner_id = account.id) AND subject IS NOT NULL
      ORDER BY (id = account.primary_identity_id) DESC NULLS LAST, id
      LIMIT 1
    ) identity ON true
    WHERE token_hash = $1 AND expires_at > now()
  `, [hash(token)]);
  return result.rows[0] ?? null;
}

export async function revokeSession(db, token) {
  if (token) await db.query("DELETE FROM mashiro_auth.sessions WHERE token_hash = $1", [hash(token)]);
}

export async function transaction(pool, action) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await action(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function issueSession(db, accountId, req, method, appTokenHash = null) {
  const token = randomToken();
  await revokeSession(db, req.cookies.session);
  await db.query(`
    INSERT INTO mashiro_auth.sessions (token_hash, account_id, expires_at, device, method, app_token_hash)
    VALUES ($1, $2, now() + make_interval(secs => $3), $4, $5, $6)
  `, [hash(token), accountId, sessionLifetime, deviceName(req), method, appTokenHash]);
  return token;
}

export async function accountFor(db, profile) {
  const account = await db.query(`
    INSERT INTO mashiro_auth.accounts (provider, subject, name, avatar_url)
    VALUES ($1, $2, $3, $4)
    ON CONFLICT (provider, subject) DO UPDATE
    SET name = excluded.name, avatar_url = excluded.avatar_url
    RETURNING coalesce(owner_id, id) AS owner
  `, [profile.provider, profile.id, profile.name, profile.avatarUrl]);
  return account.rows[0].owner;
}

export async function loginProfile(db, profile, req, method = profile.provider) {
  return issueSession(db, await accountFor(db, profile), req, method);
}

export async function hasProvider(db, accountId, provider) {
  const { rowCount } = await db.query(`SELECT 1 FROM mashiro_auth.accounts
    WHERE (id = $1 OR owner_id = $1) AND provider = $2 AND subject IS NOT NULL LIMIT 1`, [accountId, provider]);
  return rowCount > 0;
}

// One Yandex and one Discord account per profile, and one profile per account.
export async function linkProfile(db, profile, sessionHash) {
  const { rows: [session] } = await db.query(`SELECT account_id FROM mashiro_auth.sessions
    WHERE token_hash = $1 AND expires_at > now()`, [sessionHash]);
  if (!session) return "failed";
  await lockProfile(db, session.account_id);
  if (await hasProvider(db, session.account_id, profile.provider)) return "exists";
  const linked = await db.query(`
    INSERT INTO mashiro_auth.accounts (provider, subject, name, avatar_url, owner_id)
    VALUES ($1, $2, $3, $4, $5)
    ON CONFLICT (provider, subject) DO NOTHING
  `, [profile.provider, profile.id, profile.name, profile.avatarUrl, session.account_id]);
  return linked.rowCount ? "ok" : "taken";
}
