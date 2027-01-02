import { createCountLimiter } from "../../share/src/rateLimit.mjs";
import { appBearer, hash } from "../tokens.mjs";

export function appAuthorization(db) {
  const limiter = createCountLimiter({ max: 60, windowMs: 60000 });

  return action => async (req, reply) => {
    const token = appBearer(req.headers.authorization);
    if (!token) return reply.code(401).send();
    const tokenHash = hash(token);
    const { rows: [row] } = await db.query(`UPDATE mashiro_auth.app_tokens SET used_at = now()
      WHERE token_hash = $1 AND used_at >= now() - interval '90 days' RETURNING account_id`, [tokenHash]);
    if (!row) return reply.code(401).send();
    const allowed = limiter.take(row.account_id);
    if (!allowed.ok) return reply.header("Retry-After", allowed.retryAfter).code(429).send();
    return action(req, reply, row.account_id, tokenHash);
  };
}
