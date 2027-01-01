import { transaction } from "./sessions.mjs";
import { card, cardColumns, cardSource, friendList } from "./social.mjs";

const devicesPerFriend = 8;
const friendship = `link.accepted AND ((link.requester = $1 AND link.recipient = profile.account_id)
  OR (link.recipient = $1 AND link.requester = profile.account_id))`;

async function friendId(db, accountId, handle) {
  const { rows: [friend] } = await db.query(`SELECT profile.account_id AS id FROM mashiro_auth.profiles profile
    JOIN mashiro_auth.friends link ON ${friendship} WHERE profile.handle = $2`, [accountId, handle]);
  return friend?.id;
}

export async function saveInviteKey(db, accountId, tokenHash, key) {
  await transaction(db, async client => {
    await client.query(`UPDATE mashiro_auth.app_tokens SET invite_key = NULL
      WHERE account_id = $1 AND (invite_key = $2 OR token_hash = $3)`, [accountId, key, tokenHash]);
    await client.query("DELETE FROM mashiro_auth.room_invites WHERE token_hash = $1", [tokenHash]);
    await client.query("UPDATE mashiro_auth.app_tokens SET invite_key = $2 WHERE token_hash = $1", [tokenHash, key]);
  });
}

export async function inviteFriends(db, accountId) {
  const { friends } = await friendList(db, accountId);
  const { rows } = await db.query(`SELECT profile.handle, array_agg(device.invite_key ORDER BY device.invite_key) AS keys
    FROM mashiro_auth.profiles profile
    JOIN mashiro_auth.friends link ON ${friendship}
    JOIN LATERAL (
      SELECT invite_key FROM mashiro_auth.app_tokens
      WHERE account_id = profile.account_id AND invite_key IS NOT NULL
      ORDER BY used_at DESC LIMIT ${devicesPerFriend}
    ) device ON true
    GROUP BY profile.handle`, [accountId]);
  const keys = new Map(rows.map(row => [row.handle, row.keys]));
  return friends.map(({ handle, name, avatarUrl, online }) => ({
    handle, name, avatarUrl, online: online === true, keys: keys.get(handle) ?? [],
  }));
}

export async function sendInvite(db, accountId, handle, boxes) {
  const recipient = await friendId(db, accountId, handle);
  if (!recipient) return false;
  await db.query(`INSERT INTO mashiro_auth.room_invites (sender_id, token_hash, sealed)
    SELECT $1, device.token_hash, box.sealed
    FROM jsonb_to_recordset($3::jsonb) AS box(key text, sealed text)
    JOIN mashiro_auth.app_tokens device ON device.account_id = $2 AND device.invite_key = box.key
    JOIN mashiro_auth.profiles profile ON profile.account_id = device.account_id
    WHERE coalesce(profile.invites_paused_until <= now(), true) AND NOT EXISTS (
      SELECT 1 FROM mashiro_auth.invite_mutes mute
      WHERE mute.account_id = $2 AND mute.sender_id = $1 AND coalesce(mute.until > now(), true))
    ON CONFLICT (sender_id, token_hash) DO UPDATE SET
      id = gen_random_uuid(), sealed = excluded.sealed, expires_at = excluded.expires_at`,
  [accountId, recipient, JSON.stringify(boxes)]);
  return true;
}

export async function inbox(db, accountId, tokenHash) {
  const [invites, muted, own] = await Promise.all([
    db.query(`SELECT ${cardColumns}, invite.id, invite.sealed, invite.expires_at
      FROM mashiro_auth.room_invites invite
      JOIN ${cardSource} ON profile.account_id = invite.sender_id
      JOIN mashiro_auth.friends link ON ${friendship}
      WHERE invite.token_hash = $2 AND invite.expires_at > now() ORDER BY invite.expires_at`, [accountId, tokenHash]),
    db.query(`SELECT ${cardColumns}, mute.until FROM mashiro_auth.invite_mutes mute
      JOIN ${cardSource} ON profile.account_id = mute.sender_id
      JOIN mashiro_auth.friends link ON ${friendship}
      WHERE mute.account_id = $1 AND coalesce(mute.until > now(), true) ORDER BY profile.handle`, [accountId]),
    db.query(`SELECT device.invite_key AS key, profile.invites_paused_until AS "pausedUntil"
      FROM mashiro_auth.app_tokens device JOIN mashiro_auth.profiles profile ON profile.account_id = device.account_id
      WHERE device.token_hash = $1`, [tokenHash]),
  ]);
  const { key = null, pausedUntil = null } = own.rows[0] ?? {};
  const person = row => {
    const { handle, name, avatarUrl } = card(row, "friend");
    return { handle, name, avatarUrl };
  };
  return {
    key,
    pausedUntil: pausedUntil > new Date() ? pausedUntil : null,
    muted: muted.rows.map(row => ({ ...person(row), until: row.until })),
    invites: invites.rows.map(row => ({ id: row.id, sealed: row.sealed, expiresAt: row.expires_at, sender: person(row) })),
  };
}

export async function dismissInvite(db, accountId, id) {
  await db.query(`DELETE FROM mashiro_auth.room_invites invite USING mashiro_auth.app_tokens device
    WHERE invite.token_hash = device.token_hash AND device.account_id = $1 AND invite.sender_id IN (
      SELECT answered.sender_id FROM mashiro_auth.room_invites answered
      JOIN mashiro_auth.app_tokens owned ON owned.token_hash = answered.token_hash
      WHERE answered.id::text = $2 AND owned.account_id = $1)`, [accountId, id]);
}

const clearFrom = (db, accountId, senderId) => db.query(`DELETE FROM mashiro_auth.room_invites invite
  USING mashiro_auth.app_tokens device WHERE invite.token_hash = device.token_hash AND device.account_id = $1
    AND ($2::integer IS NULL OR invite.sender_id = $2)`, [accountId, senderId]);

export async function pauseInvites(db, accountId, minutes) {
  await transaction(db, async client => {
    await client.query(`UPDATE mashiro_auth.profiles SET invites_paused_until =
      CASE WHEN $2::integer = 0 THEN NULL ELSE now() + make_interval(mins => $2::integer) END
      WHERE account_id = $1`, [accountId, minutes]);
    if (minutes) await clearFrom(client, accountId, null);
  });
}

export async function muteInvites(db, accountId, handle, minutes) {
  const sender = await friendId(db, accountId, handle);
  if (!sender) return false;
  await transaction(db, async client => {
    await client.query(`INSERT INTO mashiro_auth.invite_mutes (account_id, sender_id, until)
      VALUES ($1, $2, now() + make_interval(mins => $3::integer))
      ON CONFLICT (account_id, sender_id) DO UPDATE SET until = excluded.until`, [accountId, sender, minutes]);
    await clearFrom(client, accountId, sender);
  });
  return true;
}

export async function unmuteInvites(db, accountId, handle) {
  await db.query(`DELETE FROM mashiro_auth.invite_mutes USING mashiro_auth.profiles profile
    WHERE invite_mutes.account_id = $1 AND invite_mutes.sender_id = profile.account_id AND profile.handle = $2`,
  [accountId, handle]);
}
