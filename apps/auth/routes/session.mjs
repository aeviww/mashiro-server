import { findUser, revokeSession } from "../db/sessions.mjs";
import { isAdmin } from "../db/admins.mjs";
import { hash } from "../tokens.mjs";

export async function sessionRoutes(app, { db, providers, cookies }) {
  app.get("/auth/session", async req => {
    const user = await findUser(db, req.cookies.session);
    const data = { user, providers: [...providers.keys()] };
    if (!user) return data;

    const [accounts, sessions, keys, admin] = await Promise.all([
      db.query(`SELECT id, provider, name, avatar_url AS "avatarUrl"
        FROM mashiro_auth.accounts WHERE (id = $1 OR owner_id = $1) AND subject IS NOT NULL ORDER BY id`, [user.id]),
      db.query(`SELECT id, device, method, created_at AS "createdAt", expires_at AS "expiresAt",
          token_hash = $2 AS current
        FROM mashiro_auth.sessions WHERE account_id = $1 AND expires_at > now()
        ORDER BY current DESC, created_at DESC`, [user.id, hash(req.cookies.session)]),
      db.query(`SELECT id, device, created_at AS "createdAt"
        FROM mashiro_auth.passkeys WHERE account_id = $1 ORDER BY created_at DESC`, [user.id]),
      isAdmin(db, user.id),
    ]);
    return { ...data, user: { ...user, admin }, accounts: accounts.rows, sessions: sessions.rows, passkeys: keys.rows };
  });

  app.delete("/auth/sessions/:id", async (req, reply) => {
    const user = await findUser(db, req.cookies.session);
    if (!user) return reply.code(401).send();
    await db.query(`DELETE FROM mashiro_auth.sessions
      WHERE account_id = $1 AND token_hash <> $2 AND (id::text = $3 OR $3 = 'others')`,
      [user.id, hash(req.cookies.session), req.params.id]);
    return reply.code(204).send();
  });

  app.post("/auth/logout", async (req, reply) => {
    await revokeSession(db, req.cookies.session);
    reply.clearCookie("session", cookies);
    return reply.code(204).send();
  });
}
