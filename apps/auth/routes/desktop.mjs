import { appBearer, hash, randomToken, ticketBody, validToken } from "../tokens.mjs";
import { findUser, issueSession, sessionLifetime, transaction } from "../db/sessions.mjs";
import { ensureProfile } from "../db/social.mjs";

export async function desktopRoutes(app, { db, cookies }) {
  app.post("/auth/desktop/start", async (req, reply) => {
    const link = req.body?.link === true;
    const user = await findUser(db, req.cookies.session);
    if (link && !user) return reply.code(401).send();
    if (!link && user) return reply.code(409).send();
    const profile = link ? await ensureProfile(db, user.id) : null;
    const browser = randomToken();
    const ticket = randomToken();
    await db.query(`WITH replaced AS (
      DELETE FROM mashiro_auth.challenges WHERE browser_hash = $5 AND kind IN ('desktop', 'app-link')
    ) INSERT INTO mashiro_auth.challenges (browser_hash, kind, challenge, session_hash)
      VALUES ($1, $2, $3, $4)`, [hash(browser), link ? "app-link" : "desktop", hash(ticket),
      link ? hash(req.cookies.session) : null, req.cookies.desktop ? hash(req.cookies.desktop) : null]);
    reply.setCookie("desktop", browser, { ...cookies, maxAge: 120 });
    return { ticket, ...(profile && { account: { name: profile.display_name || "@" + profile.handle, handle: profile.handle } }) };
  });

  // Only the separate browser-login key from explicit pairing can approve a sign-in.
  // The key used for activity, friends, and sharing cannot upgrade itself to a web session.
  app.post("/auth/desktop/approve", async (req, reply) => {
    if (!ticketBody(req.body)) return reply.code(400).send();
    const { ticket } = req.body;
    const token = appBearer(req.headers.authorization);
    if (!token) return reply.code(401).send();
    const { rows: [result] } = await db.query(`WITH device AS (
      SELECT token_hash FROM mashiro_auth.app_tokens
      WHERE login_token_hash = $2 AND used_at >= now() - interval '90 days'
    ), approved AS (
      UPDATE mashiro_auth.challenges SET kind = 'app-login',
        profile = jsonb_build_object('appTokenHash', device.token_hash)
      FROM device WHERE kind = 'desktop' AND challenge = $1 AND expires_at > now()
      RETURNING 1
    ) SELECT EXISTS (SELECT 1 FROM device) AS valid, EXISTS (SELECT 1 FROM approved) AS approved,
      EXISTS (SELECT 1 FROM mashiro_auth.app_tokens
              WHERE token_hash = $2 AND used_at >= now() - interval '90 days') AS regular`,
    [hash(ticket), hash(token)]);
    return reply.code(result.approved ? 204 : result.valid ? 410 : result.regular ? 409 : 401).send();
  });

  app.post("/auth/desktop/finish", async (req, reply) => {
    if (!req.cookies.desktop || !ticketBody(req.body)) return reply.code(410).send();
    const token = await transaction(db, async client => {
      const row = await client.query(`SELECT kind, profile, session_hash FROM mashiro_auth.challenges
        WHERE browser_hash = $1 AND challenge = $2 AND expires_at > now() FOR UPDATE`,
        [hash(req.cookies.desktop), hash(req.body.ticket)]);
      const item = row.rows[0];
      if (!item || item.kind === "denied") return null;
      if (item.session_hash) {
        if (!req.cookies.session || hash(req.cookies.session) !== item.session_hash ||
          !await findUser(client, req.cookies.session)) return null;
        if (item.kind !== "app-linked") return;
        await client.query("DELETE FROM mashiro_auth.challenges WHERE browser_hash = $1", [hash(req.cookies.desktop)]);
        return true;
      }
      // Do not turn old, Yandex-token approvals into logins after the migration, or switch an
      // account if another tab has signed in since this browser asked the app to approve.
      if (await findUser(client, req.cookies.session)) return null;
      if (item.kind !== "app-login") return item.kind === "desktop" ? undefined : null;
      await client.query("DELETE FROM mashiro_auth.challenges WHERE browser_hash = $1", [hash(req.cookies.desktop)]);
      const { appTokenHash } = item.profile ?? {};
      if (!validToken(appTokenHash)) return null;
      const { rows: [device] } = await client.query(`UPDATE mashiro_auth.app_tokens SET used_at = now()
        WHERE token_hash = $1 AND login_token_hash IS NOT NULL
          AND used_at >= now() - interval '90 days' RETURNING account_id`, [appTokenHash]);
      return device ? issueSession(client, device.account_id, req, "desktop", appTokenHash) : null;
    });
    if (token === undefined) return reply.code(202).send({ pending: true });
    reply.clearCookie("desktop", cookies);
    if (!token) return reply.code(410).send();
    if (token === true) return { pending: false };
    reply.setCookie("session", token, { ...cookies, maxAge: sessionLifetime });
    return { pending: false };
  });

  app.delete("/auth/desktop", async (req, reply) => {
    if (req.cookies.desktop) {
      const { ticket } = req.body ?? {};
      if (ticket !== undefined && !validToken(ticket)) {
        return reply.code(400).send();
      }
      const removed = await db.query(`DELETE FROM mashiro_auth.challenges
        WHERE browser_hash = $1 AND ($2::text IS NULL OR challenge = $2)`,
      [hash(req.cookies.desktop), ticket ? hash(ticket) : null]);
      if (removed.rowCount || ticket === undefined) reply.clearCookie("desktop", cookies);
    }
    return reply.code(204).send();
  });
}
