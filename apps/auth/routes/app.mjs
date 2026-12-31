import { createCountLimiter } from "../../share/src/rateLimit.mjs";
import { accountFor, transaction } from "../db/sessions.mjs";
import { collected, ensureProfile, kinds, ownCard, record, saveSettings, settings } from "../db/social.mjs";
import { hash, randomToken } from "../tokens.mjs";
import { trackCoverUrl, yandexAccount } from "../yandex.mjs";

const devices = ["Windows", "macOS", "Linux"];
const text = (value, max) => typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;

function trackOf(value) {
  // Only tracks from the Yandex Music catalogue. Names of local files never belong here.
  if (!/^\d{1,20}$/.test(value?.id)) return null;
  const title = text(value.title, 200);
  const artist = text(value.artist, 200);
  if (!title || !artist) return null;
  return { id: value.id, title, artist, cover: trackCoverUrl(value.cover),
    albumId: /^\d{1,20}$/.test(value.albumId) ? value.albumId : null };
}

export async function appRoutes(app, { db, send, pass }) {
  const limiter = createCountLimiter({ max: 60, windowMs: 60000 });

  app.get("/auth/track-cover/:id", async (req, reply) => {
    const { id } = req.params;
    if (!/^\d{1,20}$/.test(id)) return reply.code(404).send();
    const track = await send(`https://api.music.yandex.net/tracks/${id}`, {
      redirect: "error", signal: AbortSignal.timeout(3000),
    }).then(async response => {
      if (!response.ok) return null;
      return (await response.json()).result?.[0];
    }).catch(() => null);
    const cover = trackCoverUrl(track?.coverUri) ?? trackCoverUrl(track?.albums?.[0]?.coverUri);
    if (!cover) return reply.code(404).send();
    return reply.header("Cache-Control", "public, max-age=86400").redirect(cover);
  });

  async function answer(profile) {
    const { handle, displayName, name, avatarUrl } = await ownCard(db, profile.account_id);
    return { visibility: profile.visibility, collected: collected(profile),
      profile: { handle, name: displayName || name, avatarUrl } };
  }

  // Browsers send Origin and are refused in auth.mjs.
  app.post("/auth/app/connect", async (req, reply) => {
    const { authorization } = req.headers;
    if (!/^OAuth \S+$/.test(authorization)) return reply.code(400).send();
    const { ticket, previousToken } = req.body ?? {};
    if (ticket !== undefined && (typeof ticket !== "string" || !/^[\w-]{43}$/.test(ticket))) {
      return reply.code(400).send();
    }
    const identity = await yandexAccount(authorization, send).catch(() => null);
    if (!identity) return reply.code(401).send();
    const token = randomToken();
    const device = devices.includes(req.body?.device) ? req.body.device : "Компьютер";
    const profile = await transaction(db, async client => {
      let accountId;
      let sessionHash;
      if (ticket) {
        const { rows: [session] } = await client.query(`SELECT sessions.account_id, sessions.token_hash FROM mashiro_auth.sessions
          JOIN mashiro_auth.challenges ON challenges.session_hash = sessions.token_hash
          WHERE challenges.challenge = $1 AND challenges.kind = 'app-link'
            AND challenges.expires_at > now() AND sessions.expires_at > now()
          FOR UPDATE OF challenges FOR KEY SHARE OF sessions`, [hash(ticket)]);
        if (!session) return null;
        accountId = session.account_id;
        sessionHash = session.token_hash;
        await client.query("UPDATE mashiro_auth.challenges SET kind = 'app-linked' WHERE challenge = $1", [hash(ticket)]);
      } else {
        accountId = await accountFor(client, identity);
      }
      const profile = await ensureProfile(client, accountId);
      const tokenHash = hash(token);
      await client.query(`INSERT INTO mashiro_auth.app_tokens (token_hash, account_id, device, desktop_subject)
        VALUES ($1, $2, $3, $4)`, [tokenHash, accountId, device, ticket ? identity.id : null]);
      if (sessionHash && typeof previousToken === "string" && /^[\w-]{43}$/.test(previousToken)) {
        const previousHash = hash(previousToken);
        await client.query(`UPDATE mashiro_auth.sessions SET app_token_hash = $3
          WHERE token_hash = $1 AND app_token_hash = $2`, [sessionHash, previousHash, tokenHash]);
        await client.query("DELETE FROM mashiro_auth.app_tokens WHERE token_hash = $1", [previousHash]);
      }
      return profile;
    });
    if (!profile) return reply.code(410).send();
    return { token, handle: profile.handle, ...await answer(profile) };
  });

  function authorized(action) {
    return async (req, reply) => {
      const token = /^Bearer ([\w-]{43})$/.exec(req.headers.authorization)?.[1];
      if (!token) return reply.code(401).send();
      const { rows: [row] } = await db.query(`UPDATE mashiro_auth.app_tokens SET used_at = now()
        WHERE token_hash = $1 RETURNING account_id`, [hash(token)]);
      if (!row) return reply.code(401).send();
      const allowed = limiter.take(row.account_id);
      if (!allowed.ok) return reply.header("Retry-After", allowed.retryAfter).code(429).send();
      return action(req, reply, row.account_id, hash(token));
    };
  }

  // The app can only start or stop collecting. Who sees the result is chosen on the site.
  app.post("/auth/app/collect", authorized(async (req, reply, accountId) => {
    const entries = Object.entries(req.body ?? {});
    if (entries.some(([key, value]) => !kinds.includes(key) || typeof value !== "boolean")) {
      return reply.code(400).send();
    }
    const profile = await transaction(db, async client => {
      const current = settings(await ensureProfile(client, accountId));
      const changes = entries.filter(([key, on]) => on !== (current[key] !== "off"))
        .map(([key, on]) => [key, on ? "me" : "off"]);
      await saveSettings(client, accountId, Object.fromEntries(changes));
      return ensureProfile(client, accountId);
    });
    return answer(profile);
  }));

  app.post("/auth/app/activity", authorized(async (req, reply, accountId) => {
    const { playing = null, listened = [] } = req.body ?? {};
    if (!Array.isArray(listened) || listened.length > 50) return reply.code(400).send();
    const track = playing && trackOf(playing);
    const items = listened.map(item => ({
      track: trackOf(item?.track), seconds: item?.seconds, counted: item?.counted === true,
    }));
    if ((playing && !track) || items.some(({ track, seconds }) =>
      !track || !Number.isInteger(seconds) || seconds < 0 || seconds > 3600)) return reply.code(400).send();
    const profile = await transaction(db, client => record(client, accountId, { playing: track, listened: items }));
    return answer(profile);
  }));

  // The person joins rooms under the name from the site. The pass is bound to one device key,
  // so a relay or another guest cannot use it. The name from Yandex is never put into it.
  app.post("/auth/app/together", authorized(async (req, reply, accountId) => {
    if (!pass) return reply.code(503).send();
    const { key, avatar } = req.body ?? {};
    if (!/^[0-9a-f]{64}$/.test(key)) return reply.code(400).send();
    const card = await ownCard(db, accountId);
    if (!card) return reply.code(401).send();
    return { pass: pass.issue(key, { handle: card.handle, name: card.displayName || "@" + card.handle,
      avatar: avatar === true ? card.avatarUrl : null }) };
  }));

  app.delete("/auth/app", authorized(async (req, reply, accountId, tokenHash) => {
    await db.query("DELETE FROM mashiro_auth.app_tokens WHERE token_hash = $1", [tokenHash]);
    return reply.code(204).send();
  }));
}
