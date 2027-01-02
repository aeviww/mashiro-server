import { transaction } from "../db/sessions.mjs";
import { collected, ensureProfile, kinds, ownCard, record, saveSettings, settings } from "../db/social.mjs";
import { hash, randomToken, ticketBody, validToken } from "../tokens.mjs";
import { trackCoverUrl } from "../yandex.mjs";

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

export async function appRoutes(app, { db, pass, authorized }) {
  async function answer(profile, client = db) {
    const { handle, displayName, name, avatarUrl } = await ownCard(client, profile.account_id);
    return { visibility: profile.visibility, collected: collected(profile),
      profile: { handle, name: displayName || name, avatarUrl } };
  }

  const linkSessions = `FROM mashiro_auth.sessions AS sessions
    JOIN mashiro_auth.challenges AS challenges ON challenges.session_hash = sessions.token_hash`;
  const pendingLink = `WHERE challenges.challenge = $1 AND challenges.kind = 'app-link'
      AND challenges.expires_at > now() AND sessions.expires_at > now()`;

  // Only a valid, unconsumed browser ticket can see these two non-provider profile fields.
  app.post("/auth/app/connect/preview", async (req, reply) => {
    if (req.headers.authorization !== undefined || !ticketBody(req.body)) return reply.code(400).send();
    const { rows: [profile] } = await db.query(`SELECT profiles.handle, profiles.display_name ${linkSessions}
      JOIN mashiro_auth.profiles AS profiles ON profiles.account_id = sessions.account_id ${pendingLink}`,
    [hash(req.body.ticket)]);
    if (!profile) return reply.code(410).send();
    return { name: profile.display_name || "@" + profile.handle, handle: profile.handle };
  });

  // Browsers send Origin and are refused in auth.mjs. The random ticket is a one-time
  // credential issued by a signed-in browser; it is never combined with a Yandex token or UID.
  app.post("/auth/app/connect", async (req, reply) => {
    if (req.headers.authorization !== undefined || !ticketBody(req.body, ["device", "previousToken"])) {
      return reply.code(400).send();
    }
    const { ticket, previousToken } = req.body;
    if (previousToken != null && !validToken(previousToken)) return reply.code(400).send();
    const token = randomToken();
    const loginToken = randomToken();
    const device = devices.includes(req.body?.device) ? req.body.device : "Компьютер";
    const result = await transaction(db, async client => {
      const { rows: [session] } = await client.query(`SELECT sessions.account_id, sessions.token_hash, challenges.browser_hash
        ${linkSessions} ${pendingLink} FOR UPDATE OF challenges FOR KEY SHARE OF sessions`, [hash(ticket)]);
      if (!session) return null;
      const { account_id: accountId, token_hash: sessionHash, browser_hash: browserHash } = session;
      await client.query("UPDATE mashiro_auth.challenges SET kind = 'app-linked' WHERE browser_hash = $1", [browserHash]);
      const profile = await ensureProfile(client, accountId);
      const tokenHash = hash(token);
      await client.query(`INSERT INTO mashiro_auth.app_tokens (token_hash, account_id, device, login_token_hash)
        VALUES ($1, $2, $3, $4)`, [tokenHash, accountId, device, hash(loginToken)]);
      if (previousToken) {
        const previousHash = hash(previousToken);
        await client.query(`UPDATE mashiro_auth.sessions SET app_token_hash = $3
          WHERE token_hash = $1 AND app_token_hash = $2 AND account_id = $4`,
        [sessionHash, previousHash, tokenHash, accountId]);
        await client.query("DELETE FROM mashiro_auth.app_tokens WHERE token_hash = $1 AND account_id = $2", [previousHash, accountId]);
      }
      return { handle: profile.handle, ...await answer(profile, client) };
    });
    if (!result) return reply.code(410).send();
    return { token, loginToken, ...result };
  });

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
