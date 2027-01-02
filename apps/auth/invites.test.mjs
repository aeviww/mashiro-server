import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { after, before } from "node:test";
import { createAuth } from "./auth.mjs";
import { connect } from "./db/connect.mjs";
import { startPostgres } from "./db/local.mjs";
import { accountFor, issueSession } from "./db/sessions.mjs";

let directory;
let postgres;
let db;
let app;

before(async () => {
  directory = await mkdtemp(join(tmpdir(), "mashiro-invites-"));
  postgres = await startPostgres(directory, 55434);
  db = await connect(postgres.connectionString);
  app = createAuth({ db, env: {}, send: async () => assert.fail("unexpected external request") });
});

after(async () => {
  await app?.close();
  await db?.end();
  await postgres?.stop();
  if (directory) await rm(directory, { recursive: true, force: true, maxRetries: 3 });
});

const sealed = letter => letter.repeat(44) + "." + letter.repeat(80);
const keyOf = digit => digit.repeat(64);

async function device(id, key) {
  const accountId = await accountFor(db, { provider: "yandex", id: String(id), name: "user" + id, avatarUrl: null });
  const session = await issueSession(db, accountId, { headers: {}, cookies: {} }, "fixture");
  const pairing = await app.inject({ method: "POST", url: "/auth/desktop/start",
    headers: { origin: "http://127.0.0.1:3000" }, cookies: { session }, payload: { link: true } });
  assert.equal(pairing.statusCode, 200);
  const response = await app.inject({ method: "POST", url: "/auth/app/connect",
    payload: { ticket: pairing.json().ticket, device: "Windows" } });
  assert.equal(response.statusCode, 200);
  const { token, handle } = response.json();
  const call = (method, path, payload) => app.inject({ method, url: "/auth/app/" + path,
    headers: { authorization: "Bearer " + token }, payload });
  if (key) assert.equal((await call("POST", "invites/key", { key })).statusCode, 204);
  return { handle, token, call, inbox: async () => (await call("GET", "invites")).json() };
}

async function befriend(first, second, accepted = true) {
  await db.query(`INSERT INTO mashiro_auth.friends (requester, recipient, accepted)
    SELECT a.account_id, b.account_id, $3 FROM mashiro_auth.profiles a, mashiro_auth.profiles b
    WHERE a.handle = $1 AND b.handle = $2`, [first.handle, second.handle, accepted]);
}

const invite = (from, to, ...keys) => from.call("POST", "invites", {
  handle: to.handle, boxes: keys.map(key => ({ key, sealed: sealed("A") })),
});

test("only accepted friends see device keys and can invite", async () => {
  const host = await device(101);
  const friend = await device(102, keyOf("a"));
  const pending = await device(103, keyOf("b"));
  const stranger = await device(104, keyOf("c"));
  await befriend(host, friend);
  await befriend(host, pending, false);
  const { friends } = (await host.call("GET", "friends")).json();
  assert.deepEqual(friends, [{ handle: friend.handle, name: "@" + friend.handle, avatarUrl: null, online: false, keys: [keyOf("a")] }]);
  assert.equal((await invite(host, friend, keyOf("a"))).statusCode, 204);
  assert.equal((await invite(host, pending, keyOf("b"))).statusCode, 404);
  assert.equal((await invite(host, stranger, keyOf("c"))).statusCode, 404);
  assert.deepEqual((await pending.inbox()).invites, []);
  const { invites: [received], key } = await friend.inbox();
  assert.equal(key, keyOf("a"));
  assert.equal(received.sealed, sealed("A"));
  assert.equal(received.sender.handle, host.handle);
});

test("a box reaches only the device it was sealed for", async () => {
  const host = await device(111);
  const laptop = await device(112, keyOf("1"));
  const desktop = await device(112, keyOf("2"));
  const other = await device(113, keyOf("3"));
  await befriend(laptop, host);
  await befriend(host, other);
  assert.equal((await invite(host, laptop, keyOf("2"), keyOf("3"))).statusCode, 204);
  assert.deepEqual((await laptop.inbox()).invites, []);
  assert.deepEqual((await other.inbox()).invites, []);
  assert.equal((await invite(host, laptop, keyOf("1"), keyOf("2"))).statusCode, 204);
  const [{ id }] = (await laptop.inbox()).invites;
  assert.equal((await desktop.inbox()).invites.length, 1);
  await other.call("DELETE", "invites/" + id);
  assert.equal((await laptop.inbox()).invites.length, 1);
  await laptop.call("DELETE", "invites/" + id);
  assert.deepEqual((await desktop.inbox()).invites, []);
});

test("mutes and pauses are silent for the sender", async () => {
  const host = await device(121);
  const second = await device(122);
  const friend = await device(123, keyOf("d"));
  await befriend(host, friend);
  await befriend(second, friend);
  await invite(host, friend, keyOf("d"));
  assert.equal((await friend.call("POST", "invites/mutes/" + host.handle, { minutes: null })).statusCode, 204);
  assert.deepEqual((await friend.inbox()).invites, []);
  assert.equal((await invite(host, friend, keyOf("d"))).statusCode, 204);
  assert.equal((await invite(second, friend, keyOf("d"))).statusCode, 204);
  const state = await friend.inbox();
  assert.deepEqual(state.invites.map(item => item.sender.handle), [second.handle]);
  assert.deepEqual(state.muted.map(({ handle, until }) => [handle, until]), [[host.handle, null]]);
  assert.deepEqual((await host.call("GET", "friends")).json().friends[0].keys, [keyOf("d")]);

  await friend.call("POST", "invites/mutes/" + host.handle, { minutes: 60 });
  assert.ok(new Date((await friend.inbox()).muted[0].until) > new Date());
  await db.query("UPDATE mashiro_auth.invite_mutes SET until = now() - interval '1 second'");
  assert.deepEqual((await friend.inbox()).muted, []);
  await friend.call("DELETE", "invites/mutes/" + host.handle);

  assert.equal((await friend.call("POST", "invites/pause", { minutes: 60 })).statusCode, 204);
  const paused = await friend.inbox();
  assert.ok(new Date(paused.pausedUntil) > new Date());
  assert.deepEqual(paused.invites, []);
  assert.equal((await invite(second, friend, keyOf("d"))).statusCode, 204);
  assert.deepEqual((await friend.inbox()).invites, []);
  await friend.call("POST", "invites/pause", { minutes: 0 });
  assert.equal((await friend.inbox()).pausedUntil, null);
});

test("turning invitations off, leaving friends and expiry remove them", async () => {
  const host = await device(131);
  const friend = await device(132, keyOf("e"));
  await befriend(host, friend);
  await invite(host, friend, keyOf("e"));
  assert.equal((await friend.call("DELETE", "invites/key")).statusCode, 204);
  assert.equal((await friend.inbox()).key, null);
  assert.deepEqual((await host.call("GET", "friends")).json().friends[0].keys, []);
  await friend.call("POST", "invites/key", { key: keyOf("e") });
  assert.deepEqual((await friend.inbox()).invites, []);
  await invite(host, friend, keyOf("e"));
  await db.query("UPDATE mashiro_auth.room_invites SET expires_at = now()");
  assert.deepEqual((await friend.inbox()).invites, []);
  await db.query("UPDATE mashiro_auth.room_invites SET expires_at = now() + interval '1 minute'");
  assert.equal((await friend.inbox()).invites.length, 1);
  await db.query("DELETE FROM mashiro_auth.friends");
  assert.deepEqual((await friend.inbox()).invites, []);
});

test("requests are validated and limited", async () => {
  const host = await device(141);
  const friend = await device(142, keyOf("f"));
  await befriend(host, friend);
  const send = payload => host.call("POST", "invites", payload);
  const box = { key: keyOf("f"), sealed: sealed("A") };
  for (const bad of [undefined, {}, { handle: friend.handle }, { handle: friend.handle, boxes: [] },
    { handle: friend.handle, boxes: [box, box] }, { handle: [friend.handle], boxes: [box] },
    { handle: friend.handle, boxes: [{ ...box, sealed: "olive canyon spirit" }] },
    { handle: friend.handle, boxes: [{ ...box, key: "short" }] }]) {
    assert.equal((await send(bad)).statusCode, 400, JSON.stringify(bad));
  }
  for (const minutes of [-1, 1.5, "60", null, 10081]) {
    assert.equal((await host.call("POST", "invites/pause", { minutes })).statusCode, 400);
  }
  assert.equal((await host.call("POST", "invites/mutes/" + friend.handle, { minutes: 0 })).statusCode, 400);
  assert.equal((await host.call("POST", "invites/mutes/nobody_here", { minutes: 1 })).statusCode, 404);
  assert.equal((await host.call("POST", "invites/key", { key: "x" })).statusCode, 400);
  assert.equal((await invite(host, friend, keyOf("f"))).statusCode, 204);
  assert.equal((await invite(host, friend, keyOf("f"))).statusCode, 204);
  assert.equal((await invite(host, friend, keyOf("f"))).statusCode, 429);
  for (const path of ["friends", "invites"]) {
    assert.equal((await app.inject("/auth/app/" + path)).statusCode, 401);
  }
  const browser = await app.inject({ method: "POST", url: "/auth/app/invites",
    headers: { authorization: "Bearer " + host.token, origin: "http://127.0.0.1:3000" }, payload: {} });
  assert.equal(browser.statusCode, 403);
});

test("friends and invites stay closed without a token", async () => {
  const person = await device(190);
  for (const path of ["friends", "invites"]) {
    for (const method of ["GET", "HEAD"]) {
      assert.equal((await person.call(method, path)).statusCode, 200);
      assert.equal((await app.inject({ method, url: "/auth/app/" + path })).statusCode, 401);
    }
  }
});
