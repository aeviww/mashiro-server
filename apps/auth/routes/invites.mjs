import { createCountLimiter } from "../../share/src/rateLimit.mjs";
import {
  dismissInvite, inbox, inviteFriends, muteInvites, pauseInvites, saveInviteKey, sendInvite, unmuteInvites,
} from "../db/invites.mjs";

const week = 7 * 24 * 60;
const handlePattern = /^[a-z0-9_]{3,24}$/;
const keyPattern = /^[0-9a-f]{64}$/;
const sealedPattern = /^[A-Za-z0-9+/=]{44}\.[A-Za-z0-9+/=]{56,1000}$/;
const minutesBetween = (value, min) => Number.isInteger(value) && value >= min && value <= week;

function parseBoxes(value) {
  if (!Array.isArray(value) || !value.length || value.length > 8) return null;
  const boxes = value.map(box => ({ key: box?.key, sealed: box?.sealed }));
  const valid = boxes.every(({ key, sealed }) => typeof key === "string" && keyPattern.test(key)
    && typeof sealed === "string" && sealedPattern.test(sealed));
  return valid && new Set(boxes.map(box => box.key)).size === boxes.length ? boxes : null;
}

export async function inviteRoutes(app, { db, authorized }) {
  const total = createCountLimiter({ max: 20, windowMs: 60000 });
  const perFriend = createCountLimiter({ max: 2, windowMs: 60000 });

  app.get("/auth/app/friends", authorized(async (req, reply, accountId) => ({
    friends: await inviteFriends(db, accountId),
  })));

  app.get("/auth/app/invites", authorized((req, reply, accountId, tokenHash) => inbox(db, accountId, tokenHash)));

  app.post("/auth/app/invites", authorized(async (req, reply, accountId) => {
    const { handle } = req.body ?? {};
    const boxes = parseBoxes(req.body?.boxes);
    if (typeof handle !== "string" || !handlePattern.test(handle) || !boxes) return reply.code(400).send();
    for (const allowed of [total.take(accountId), perFriend.take(accountId + ":" + handle)]) {
      if (!allowed.ok) return reply.header("Retry-After", allowed.retryAfter).code(429).send();
    }
    return reply.code(await sendInvite(db, accountId, handle, boxes) ? 204 : 404).send();
  }));

  app.post("/auth/app/invites/key", authorized(async (req, reply, accountId, tokenHash) => {
    const { key } = req.body ?? {};
    if (typeof key !== "string" || !keyPattern.test(key)) return reply.code(400).send();
    await saveInviteKey(db, accountId, tokenHash, key);
    return reply.code(204).send();
  }));

  app.delete("/auth/app/invites/key", authorized(async (req, reply, accountId, tokenHash) => {
    await saveInviteKey(db, accountId, tokenHash, null);
    return reply.code(204).send();
  }));

  app.post("/auth/app/invites/pause", authorized(async (req, reply, accountId) => {
    const { minutes } = req.body ?? {};
    if (!minutesBetween(minutes, 0)) return reply.code(400).send();
    await pauseInvites(db, accountId, minutes);
    return reply.code(204).send();
  }));

  app.post("/auth/app/invites/mutes/:handle", authorized(async (req, reply, accountId) => {
    const { minutes } = req.body ?? {};
    if (minutes !== null && !minutesBetween(minutes, 1)) return reply.code(400).send();
    return reply.code(await muteInvites(db, accountId, req.params.handle, minutes) ? 204 : 404).send();
  }));

  app.delete("/auth/app/invites/mutes/:handle", authorized(async (req, reply, accountId) => {
    await unmuteInvites(db, accountId, req.params.handle);
    return reply.code(204).send();
  }));

  app.delete("/auth/app/invites/:id", authorized(async (req, reply, accountId) => {
    await dismissInvite(db, accountId, req.params.id);
    return reply.code(204).send();
  }));
}
