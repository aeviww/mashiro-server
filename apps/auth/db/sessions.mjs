import { hash, randomToken } from "../tokens.mjs";

export const sessionLifetime = 30 * 24 * 60 * 60;

export async function findUser(db, token) {
  if (!token) return null;
  const result = await db.query(`
    SELECT accounts.id, accounts.name, accounts.provider, accounts.avatar_url AS "avatarUrl"
    FROM mashiro_auth.sessions
    JOIN mashiro_auth.accounts ON accounts.id = sessions.account_id
    WHERE token_hash = $1 AND expires_at > now()
  `, [hash(token)]);
  return result.rows[0] ?? null;
}

export async function revokeSession(db, token) {
  if (!token) return;
  await db.query("DELETE FROM mashiro_auth.sessions WHERE token_hash = $1", [hash(token)]);
}

export async function createSession(pool, profile, previousToken) {
  const token = randomToken();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const account = await client.query(`
      INSERT INTO mashiro_auth.accounts (provider, subject, name, avatar_url)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (provider, subject) DO UPDATE
      SET name = excluded.name, avatar_url = excluded.avatar_url
      RETURNING id
    `, [profile.provider, profile.id, profile.name, profile.avatarUrl]);

    await revokeSession(client, previousToken);
    await client.query(`
      INSERT INTO mashiro_auth.sessions (token_hash, account_id, expires_at)
      VALUES ($1, $2, now() + make_interval(secs => $3))
    `, [hash(token), account.rows[0].id, sessionLifetime]);

    await client.query("COMMIT");
    return token;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
