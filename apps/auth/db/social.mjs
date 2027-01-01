import { randomBytes } from "node:crypto";

export const kinds = ["online", "listening", "history", "stats"];
export const levels = ["off", "me", "friends", "public"];
export const visibilities = ["private", "friends", "public"];

const presence = "interval '150 seconds'";
const reserved = new Set(["admin", "administrator", "mashiro", "support", "moderator", "official", "yandex", "discord"]);

export function validHandle(value) {
  return typeof value === "string" && /^[a-z0-9_]{3,24}$/.test(value) && !reserved.has(value);
}

// The first handle is random: it must not give away the Yandex or Discord login.
export async function ensureProfile(db, accountId) {
  await db.query(`INSERT INTO mashiro_auth.profiles (account_id, handle)
    VALUES ($1, $2) ON CONFLICT DO NOTHING`, [accountId, "id" + randomBytes(6).toString("hex")]);
  const { rows } = await db.query("SELECT * FROM mashiro_auth.profiles WHERE account_id = $1", [accountId]);
  return rows[0];
}

export function settings(profile) {
  return {
    handle: profile.handle, displayName: profile.display_name, bio: profile.bio,
    showAvatar: profile.show_avatar, visibility: profile.visibility,
    ...Object.fromEntries(kinds.map(kind => [kind, profile[kind]])),
  };
}

export const collected = profile => Object.fromEntries(kinds.map(kind => [kind, profile[kind] !== "off"]));

// Turning a kind off also erases what it had collected.
export async function forget(db, accountId, list) {
  if (list.includes("online")) {
    await db.query("UPDATE mashiro_auth.profiles SET seen_at = NULL WHERE account_id = $1", [accountId]);
  }
  if (list.includes("listening")) {
    await db.query("UPDATE mashiro_auth.profiles SET track = NULL, track_until = NULL WHERE account_id = $1", [accountId]);
  }
  if (list.includes("history")) await db.query("DELETE FROM mashiro_auth.plays WHERE account_id = $1", [accountId]);
  if (list.includes("stats")) await db.query("DELETE FROM mashiro_auth.listening_days WHERE account_id = $1", [accountId]);
}

export async function saveSettings(db, accountId, changes) {
  const columns = { handle: "handle", displayName: "display_name", bio: "bio", showAvatar: "show_avatar",
    visibility: "visibility", ...Object.fromEntries(kinds.map(kind => [kind, kind])) };
  const entries = Object.entries(changes);
  if (entries.length) {
    await db.query(`UPDATE mashiro_auth.profiles SET ${entries.map(([key], i) => `${columns[key]} = $${i + 2}`).join(", ")}
      WHERE account_id = $1`, [accountId, ...entries.map(([, value]) => value)]);
  }
  await forget(db, accountId, kinds.filter(kind => changes[kind] === "off"));
}

// `kind` must be open to this viewer, and the profile itself too.
export function visible(profile, relation, kind) {
  const level = profile[kind];
  if (level === "off") return false;
  if (relation === "self") return true;
  if (relation === "friend") return profile.visibility !== "private" && ["friends", "public"].includes(level);
  return profile.visibility === "public" && level === "public";
}

export const cardColumns = `profile.*, identity.avatar_url, coalesce(identity.name, account.name) AS account_name,
  profile.seen_at > now() - ${presence} AS is_online,
  profile.track_until > now() AS is_listening`;
export const cardSource = `mashiro_auth.profiles profile
  JOIN mashiro_auth.accounts account ON account.id = profile.account_id
  LEFT JOIN LATERAL (
    SELECT name, avatar_url FROM mashiro_auth.accounts
    WHERE (id = account.id OR owner_id = account.id) AND subject IS NOT NULL
    ORDER BY (id = account.primary_identity_id) DESC NULLS LAST, id LIMIT 1
  ) identity ON true`;

export function card(row, relation) {
  const result = { handle: row.handle, name: row.display_name || "@" + row.handle,
    avatarUrl: row.show_avatar ? row.avatar_url : null };
  if (visible(row, relation, "online")) {
    result.online = row.is_online === true;
    result.seenAt = row.seen_at;
  }
  if (visible(row, relation, "listening") && row.is_listening) result.track = row.track;
  return result;
}

// What the app shows about its owner. `avatarUrl` is the account picture: this goes to nobody else.
export async function ownCard(db, accountId) {
  const { rows: [row] } = await db.query(`SELECT profile.handle, profile.display_name AS "displayName",
      coalesce(identity.name, account.name) AS name, identity.avatar_url AS "avatarUrl", profile.show_avatar AS "showAvatar"
    FROM ${cardSource} WHERE profile.account_id = $1`, [accountId]);
  return row;
}

export async function relationTo(db, viewerId, accountId) {
  if (!viewerId) return "none";
  if (viewerId === accountId) return "self";
  const { rows: [link] } = await db.query(`SELECT requester, accepted FROM mashiro_auth.friends
    WHERE (requester = $1 AND recipient = $2) OR (requester = $2 AND recipient = $1)`, [viewerId, accountId]);
  if (!link) return "none";
  if (link.accepted) return "friend";
  return link.requester === viewerId ? "outgoing" : "incoming";
}

async function byHandle(db, handle) {
  const { rows } = await db.query(`SELECT ${cardColumns} FROM ${cardSource} WHERE profile.handle = $1`, [handle]);
  return rows[0];
}

// `as` lets owners look at their own page with the eyes of a friend or a stranger.
export async function page(db, handle, viewerId, as) {
  const row = await byHandle(db, handle);
  if (!row) return null;
  let relation = await relationTo(db, viewerId, row.account_id);
  if (relation === "self" && ["friend", "none"].includes(as)) relation = as;
  // A private profile still shows its name to friends and to people it asked to be friends.
  if (row.visibility === "private" && !["self", "friend", "incoming"].includes(relation)) return null;
  const open = relation === "self" || row.visibility === "public"
    || (row.visibility === "friends" && relation === "friend");
  const user = { ...card(row, relation), relation, visibility: relation === "self" ? row.visibility : undefined,
    limited: !open, bio: open ? row.bio : "" };
  if (!open) return user;

  if (visible(row, relation, "history")) {
    const { rows } = await db.query(`SELECT track, played_at AS "playedAt" FROM mashiro_auth.plays
      WHERE account_id = $1 ORDER BY id DESC LIMIT 7`, [row.account_id]);
    user.history = rows;
  }
  if (visible(row, relation, "stats")) {
    const [days, artists] = await Promise.all([
      db.query(`SELECT to_char(day, 'YYYY-MM-DD') AS day, sum(seconds)::integer AS seconds, sum(plays)::integer AS plays
        FROM mashiro_auth.listening_days WHERE account_id = $1 AND day > (now() AT TIME ZONE 'Europe/Moscow')::date - 30
        GROUP BY day ORDER BY day`, [row.account_id]),
      db.query(`SELECT artist, sum(seconds)::integer AS seconds, sum(plays)::integer AS plays
        FROM mashiro_auth.listening_days WHERE account_id = $1 AND day > (now() AT TIME ZONE 'Europe/Moscow')::date - 30
        GROUP BY artist ORDER BY seconds DESC, artist LIMIT 5`, [row.account_id]),
    ]);
    user.stats = { days: days.rows, artists: artists.rows };
  }
  return user;
}

export async function friendList(db, accountId) {
  const { rows } = await db.query(`SELECT ${cardColumns}, link.accepted, link.requester
    FROM mashiro_auth.friends link
    JOIN ${cardSource} ON profile.account_id = CASE WHEN link.requester = $1 THEN link.recipient ELSE link.requester END
    WHERE link.requester = $1 OR link.recipient = $1 ORDER BY link.created_at DESC`, [accountId]);
  const list = { friends: [], incoming: [], outgoing: [] };
  for (const row of rows) {
    const group = row.accepted ? "friends" : row.requester === accountId ? "outgoing" : "incoming";
    list[group].push(card(row, row.accepted ? "friend" : "none"));
  }
  list.friends.sort((a, b) => Number(!!b.track) - Number(!!a.track) || Number(!!b.online) - Number(!!a.online));
  return list;
}

export async function befriend(db, accountId, handle) {
  const target = await byHandle(db, handle);
  if (!target || target.account_id === accountId) return 404;
  const accepted = await db.query(`UPDATE mashiro_auth.friends SET accepted = true
    WHERE requester = $2 AND recipient = $1`, [accountId, target.account_id]);
  if (accepted.rowCount) return 204;
  // A private profile cannot be found this way: the answer matches an unknown handle.
  if (target.visibility === "private") {
    return await relationTo(db, accountId, target.account_id) === "none" ? 404 : 204;
  }
  await db.query(`INSERT INTO mashiro_auth.friends (requester, recipient)
    VALUES ($1, $2) ON CONFLICT DO NOTHING`, [accountId, target.account_id]);
  return 204;
}

export async function unfriend(db, accountId, handle) {
  await db.query(`DELETE FROM mashiro_auth.friends USING mashiro_auth.profiles profile
    WHERE profile.handle = $2 AND ((requester = $1 AND recipient = profile.account_id)
      OR (recipient = $1 AND requester = profile.account_id))`, [accountId, handle]);
  return 204;
}

// Checks every kind again: an outdated app must not store what was turned off on the site.
export async function record(db, accountId, { playing, listened }) {
  const { rows: [profile] } = await db.query(
    "SELECT * FROM mashiro_auth.profiles WHERE account_id = $1 FOR UPDATE", [accountId]);
  if (profile.online !== "off") {
    await db.query("UPDATE mashiro_auth.profiles SET seen_at = now() WHERE account_id = $1", [accountId]);
  }
  if (profile.listening !== "off") {
    await db.query(`UPDATE mashiro_auth.profiles SET track = $2,
      track_until = CASE WHEN $2::jsonb IS NULL THEN NULL ELSE now() + ${presence} END WHERE account_id = $1`,
    [accountId, playing ? JSON.stringify(playing) : null]);
  }
  // Only the app asks Yandex for covers. Plays saved without one get it from a later report.
  for (const { id, cover } of [playing, ...listened.map(item => item.track)].filter(track => track?.cover)) {
    await db.query(`UPDATE mashiro_auth.plays SET track = jsonb_set(track, '{cover}', to_jsonb($3::text))
      WHERE account_id = $1 AND track->>'id' = $2 AND track->>'cover' IS NULL`, [accountId, id, cover]);
  }
  for (const { track, seconds, counted } of listened) {
    if (counted && profile.history !== "off") {
      await db.query("INSERT INTO mashiro_auth.plays (account_id, track) VALUES ($1, $2)", [accountId, JSON.stringify(track)]);
    }
    if (profile.stats !== "off") {
      await db.query(`INSERT INTO mashiro_auth.listening_days (account_id, day, artist, seconds, plays)
        VALUES ($1, (now() AT TIME ZONE 'Europe/Moscow')::date, $2, $3, $4)
        ON CONFLICT (account_id, day, artist) DO UPDATE SET
          seconds = least(listening_days.seconds + excluded.seconds, 86400), plays = listening_days.plays + excluded.plays`,
      [accountId, track.artist, seconds, counted ? 1 : 0]);
    }
  }
  return profile;
}

export async function expire(db) {
  await db.query("DELETE FROM mashiro_auth.plays WHERE played_at < now() - interval '90 days'");
  await db.query("DELETE FROM mashiro_auth.listening_days WHERE day < now() - interval '1 year'");
  await db.query("DELETE FROM mashiro_auth.app_tokens WHERE used_at < now() - interval '90 days'");
  await db.query("DELETE FROM mashiro_auth.invite_mutes WHERE until <= now()");
  await db.query("UPDATE mashiro_auth.profiles SET seen_at = NULL WHERE seen_at < now() - interval '30 days'");
  await db.query("UPDATE mashiro_auth.profiles SET track = NULL, track_until = NULL WHERE track_until < now()");
}
