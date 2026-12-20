import { hash } from "../tokens.mjs";

export const attemptLifetime = 10 * 60;

export async function saveAttempt(db, provider, state, verifier) {
  await db.query("DELETE FROM mashiro_auth.attempts WHERE expires_at <= now()");
  await db.query("DELETE FROM mashiro_auth.sessions WHERE expires_at <= now()");
  await db.query(`
    INSERT INTO mashiro_auth.attempts (state_hash, provider, verifier, expires_at)
    VALUES ($1, $2, $3, now() + make_interval(secs => $4))
  `, [hash(state), provider, verifier, attemptLifetime]);
}

export async function takeAttempt(db, provider, state) {
  const result = await db.query(`
    DELETE FROM mashiro_auth.attempts
    WHERE state_hash = $1 AND provider = $2 AND expires_at > now()
    RETURNING verifier
  `, [hash(state), provider]);
  return result.rows[0];
}
