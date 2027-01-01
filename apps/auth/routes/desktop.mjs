import { hash, randomToken } from "../tokens.mjs";
import { findUser, issueSession, loginProfile, sessionLifetime, transaction } from "../db/sessions.mjs";
import { yandexAccount } from "../yandex.mjs";

export async function desktopRoutes(app, { db, cookies, send }) {
  app.post("/auth/desktop/start", async (req, reply) => {
    const link = req.body?.link === true;
    if (link && !await findUser(db, req.cookies.session)) return reply.code(401).send();
    const browser = randomToken();
    const ticket = randomToken();
    await db.query(`INSERT INTO mashiro_auth.challenges (browser_hash, kind, challenge, session_hash)
      VALUES ($1, $2, $3, $4)`, [hash(browser), link ? "app-link" : "desktop", hash(ticket),
      link ? hash(req.cookies.session) : null]);
    reply.setCookie("desktop", browser, { ...cookies, maxAge: 120 });
    return { ticket };
  });

  // Only the native client calls this endpoint. Never accept a client-supplied UID.
  app.post("/auth/desktop/approve", async (req, reply) => {
    const { ticket, appToken } = req.body ?? {};
    const authorization = req.headers.authorization;
    if (typeof ticket !== "string" || !/^[\w-]{43}$/.test(ticket) || !/^OAuth \S+$/.test(authorization)) {
      return reply.code(400).send();
    }
    if (appToken != null && (typeof appToken !== "string" || !/^[\w-]{43}$/.test(appToken))) {
      return reply.code(400).send();
    }
    const claim = await db.query(`UPDATE mashiro_auth.challenges SET kind = 'checking'
      WHERE kind = 'desktop' AND challenge = $1 AND expires_at > now() RETURNING browser_hash`, [hash(ticket)]);
    if (!claim.rowCount) return reply.code(410).send();
    const profile = await yandexAccount(authorization, send).catch(() => null);
    let status = profile ? 204 : 401;
    let kind = profile ? "approved" : "denied";
    let approved = profile;
    if (profile && appToken) {
      const appTokenHash = hash(appToken);
      const { rowCount } = await db.query(`SELECT 1 FROM mashiro_auth.app_tokens device
        LEFT JOIN mashiro_auth.accounts identity ON identity.provider = 'yandex' AND identity.subject = $2
        WHERE device.token_hash = $1 AND device.used_at >= now() - interval '90 days'
          AND (device.desktop_subject = $2 OR
            (device.desktop_subject IS NULL AND device.account_id = coalesce(identity.owner_id, identity.id)))`,
      [appTokenHash, profile.id]);
      status = rowCount ? 204 : 409;
      kind = rowCount ? "app-login" : "denied";
      approved = rowCount ? { appTokenHash } : null;
    }
    const result = await db.query(`UPDATE mashiro_auth.challenges SET kind = $2, profile = $3
      WHERE browser_hash = $1 AND kind = 'checking' AND expires_at > now()`,
      [claim.rows[0].browser_hash, kind, approved]);
    if (!result.rowCount) return reply.code(410).send();
    return reply.code(status).send();
  });

  app.post("/auth/desktop/finish", async (req, reply) => {
    if (!req.cookies.desktop || typeof req.body?.ticket !== "string" || !/^[\w-]{43}$/.test(req.body.ticket)) return reply.code(410).send();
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
      if (item.kind !== "approved" && item.kind !== "app-login") return;
      await client.query("DELETE FROM mashiro_auth.challenges WHERE browser_hash = $1", [hash(req.cookies.desktop)]);
      if (item.kind === "app-login") {
        const { appTokenHash } = item.profile;
        const { rows: [device] } = await client.query(`UPDATE mashiro_auth.app_tokens SET used_at = now()
          WHERE token_hash = $1 AND used_at >= now() - interval '90 days' RETURNING account_id`, [appTokenHash]);
        return device ? issueSession(client, device.account_id, req, "desktop", appTokenHash) : null;
      }
      const session = await loginProfile(client, item.profile, req, "desktop");
      return { session };
    });
    if (token === undefined) return reply.code(202).send({ pending: true });
    reply.clearCookie("desktop", cookies);
    if (!token) return reply.code(410).send();
    if (token === true) return { pending: false };
    const session = typeof token === "string" ? token : token.session;
    reply.setCookie("session", session, { ...cookies, maxAge: sessionLifetime });
    return { pending: false, ...(typeof token === "object" && { offerLink: true }) };
  });

  app.delete("/auth/desktop", async (req, reply) => {
    if (req.cookies.desktop) {
      const { ticket } = req.body ?? {};
      if (ticket !== undefined && (typeof ticket !== "string" || !/^[\w-]{43}$/.test(ticket))) {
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
