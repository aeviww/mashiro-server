import { createCountLimiter } from "../../share/src/rateLimit.mjs";
import { findUser, transaction } from "../db/sessions.mjs";
import {
  befriend, ensureProfile, forget, friendList, kinds, levels, page, saveSettings, settings, unfriend, validHandle,
  visibilities,
} from "../db/social.mjs";

const line = (value, max) => typeof value === "string" && [...value].length <= max && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value);

function parse(body) {
  const changes = {};
  for (const [key, value] of Object.entries(body ?? {})) {
    if (key === "handle" && validHandle(value)) changes.handle = value;
    else if (key === "displayName" && (value === null || line(value, 40))) changes.displayName = value?.trim() || null;
    else if (key === "bio" && line(value, 200)) changes.bio = value.trim();
    else if (key === "showAvatar" && typeof value === "boolean") changes.showAvatar = value;
    else if (key === "visibility" && visibilities.includes(value)) changes.visibility = value;
    else if (kinds.includes(key) && levels.includes(value)) changes[key] = value;
    else return null;
  }
  return Object.keys(changes).length ? changes : null;
}

export async function socialRoutes(app, { db }) {
  const requests = createCountLimiter({ max: 30, windowMs: 60000 });

  function signedIn(action) {
    return async (req, reply) => {
      const user = await findUser(db, req.cookies.session);
      if (!user) return reply.code(401).send();
      return action(req, reply, user);
    };
  }

  app.get("/auth/profile", signedIn(async (req, reply, user) => {
    const profile = await ensureProfile(db, user.id);
    const [view, apps] = await Promise.all([
      page(db, profile.handle, user.id),
      db.query(`SELECT id, device, created_at AS "createdAt", used_at AS "usedAt",
          login_token_hash IS NOT NULL AND used_at >= now() - interval '90 days' AS "canSignIn"
        FROM mashiro_auth.app_tokens WHERE account_id = $1 ORDER BY used_at DESC`, [user.id]),
    ]);
    return { settings: settings(profile), page: { ...view, name: profile.display_name || user.name, avatarUrl: user.avatarUrl },
      apps: apps.rows };
  }));

  app.post("/auth/profile", signedIn(async (req, reply, user) => {
    const changes = parse(req.body);
    if (!changes) return reply.code(400).send({ error: "invalid" });
    try {
      return await transaction(db, async client => {
        await ensureProfile(client, user.id);
        await saveSettings(client, user.id, changes);
        return settings(await ensureProfile(client, user.id));
      });
    } catch (error) {
      if (error.code === "23505") return reply.code(409).send({ error: "handle_taken" });
      throw error;
    }
  }));

  app.delete("/auth/profile/data/:kind", signedIn(async (req, reply, user) => {
    const { kind } = req.params;
    if (kind !== "all" && !kinds.includes(kind)) return reply.code(404).send();
    await transaction(db, client => forget(client, user.id, kind === "all" ? kinds : [kind]));
    return reply.code(204).send();
  }));

  app.delete("/auth/profile/apps/:id", signedIn(async (req, reply, user) => {
    await db.query("DELETE FROM mashiro_auth.app_tokens WHERE account_id = $1 AND id::text = $2", [user.id, req.params.id]);
    return reply.code(204).send();
  }));

  app.get("/auth/users/:handle", async (req, reply) => {
    const viewer = await findUser(db, req.cookies.session);
    const user = await page(db, req.params.handle, viewer?.id, req.query.as);
    return user ?? reply.code(404).send();
  });

  app.get("/auth/friends", signedIn((req, reply, user) => friendList(db, user.id)));

  app.post("/auth/friends/:handle", signedIn(async (req, reply, user) => {
    const allowed = requests.take(user.id);
    if (!allowed.ok) return reply.header("Retry-After", allowed.retryAfter).code(429).send();
    await ensureProfile(db, user.id);
    return reply.code(await befriend(db, user.id, req.params.handle)).send();
  }));

  app.delete("/auth/friends/:handle", signedIn(async (req, reply, user) =>
    reply.code(await unfriend(db, user.id, req.params.handle)).send()));
}
