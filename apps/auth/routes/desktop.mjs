import { hash, randomToken } from "../tokens.mjs";
import { loginProfile, sessionLifetime, transaction } from "../db/sessions.mjs";

async function yandexAccount(authorization, send) {
  const response = await send("https://api.music.yandex.net/account/status", {
    redirect: "error", signal: AbortSignal.timeout(10000),
    headers: { authorization, "X-Yandex-Music-Client": "YandexMusicAndroid/24023621" },
  });
  if (!response.ok) return null;
  const account = (await response.json()).result?.account;
  if (!Number.isSafeInteger(account?.uid) || account.uid <= 0) return null;
  const name = account.displayName || account.fullName || account.login;
  if (typeof name !== "string" || !name.trim()) return null;
  return {
    provider: "yandex", id: String(account.uid), name,
    avatarUrl: typeof account.avatarId === "string" && account.avatarId
      ? "https://avatars.yandex.net/get-yapic/" + encodeURIComponent(account.avatarId) + "/islands-200"
      : null,
  };
}

export async function desktopRoutes(app, { db, cookies, send }) {
  app.post("/auth/desktop/start", async (req, reply) => {
    const browser = randomToken();
    const ticket = randomToken();
    await db.query(`INSERT INTO mashiro_auth.challenges (browser_hash, kind, challenge)
      VALUES ($1, 'desktop', $2)`, [hash(browser), hash(ticket)]);
    reply.setCookie("desktop", browser, { ...cookies, maxAge: 120 });
    return { ticket };
  });

  // Only the native client calls this endpoint. Never accept a client-supplied UID.
  app.post("/auth/desktop/approve", async (req, reply) => {
    const ticket = req.body?.ticket;
    const authorization = req.headers.authorization;
    if (typeof ticket !== "string" || !/^[\w-]{43}$/.test(ticket) || !/^OAuth \S+$/.test(authorization)) {
      return reply.code(400).send();
    }
    const claim = await db.query(`UPDATE mashiro_auth.challenges SET kind = 'checking'
      WHERE kind = 'desktop' AND challenge = $1 AND expires_at > now() RETURNING browser_hash`, [hash(ticket)]);
    if (!claim.rowCount) return reply.code(410).send();
    const profile = await yandexAccount(authorization, send).catch(() => null);
    const result = await db.query(`UPDATE mashiro_auth.challenges SET kind = $2, profile = $3
      WHERE browser_hash = $1 AND kind = 'checking' AND expires_at > now()`,
      [claim.rows[0].browser_hash, profile ? "approved" : "denied", profile]);
    if (!result.rowCount) return reply.code(410).send();
    return reply.code(profile ? 204 : 401).send();
  });

  app.post("/auth/desktop/finish", async (req, reply) => {
    if (!req.cookies.desktop || typeof req.body?.ticket !== "string" || !/^[\w-]{43}$/.test(req.body.ticket)) return reply.code(410).send();
    const token = await transaction(db, async client => {
      const row = await client.query(`SELECT kind, profile FROM mashiro_auth.challenges
        WHERE browser_hash = $1 AND challenge = $2 AND expires_at > now() FOR UPDATE`,
        [hash(req.cookies.desktop), hash(req.body.ticket)]);
      const item = row.rows[0];
      if (!item || item.kind === "denied") return null;
      if (item.kind !== "approved") return;
      await client.query("DELETE FROM mashiro_auth.challenges WHERE browser_hash = $1", [hash(req.cookies.desktop)]);
      return loginProfile(client, item.profile, req, "desktop");
    });
    if (token === undefined) return reply.code(202).send({ pending: true });
    reply.clearCookie("desktop", cookies);
    if (!token) return reply.code(410).send();
    reply.setCookie("session", token, { ...cookies, maxAge: sessionLifetime });
    return { pending: false };
  });

  app.delete("/auth/desktop", async (req, reply) => {
    if (req.cookies.desktop) {
      await db.query("DELETE FROM mashiro_auth.challenges WHERE browser_hash = $1", [hash(req.cookies.desktop)]);
      reply.clearCookie("desktop", cookies);
    }
    return reply.code(204).send();
  });
}
