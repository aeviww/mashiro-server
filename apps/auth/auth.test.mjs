import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { after, before } from "node:test";
import { connect } from "./db/connect.mjs";
import { startPostgres } from "./db/local.mjs";
import { createAuth } from "./auth.mjs";

const origin = "http://127.0.0.1:3000";
let directory;
let postgres;
let db;

before(async () => {
  directory = await mkdtemp(join(tmpdir(), "mashiro-auth-"));
  postgres = await startPostgres(directory, 55433);
  db = await connect(postgres.connectionString);
});

after(async () => {
  await db?.end();
  await postgres?.stop();
  if (directory) await rm(directory, { recursive: true, force: true, maxRetries: 3 });
});

for (const provider of ["yandex", "discord"]) {
  test(provider + " login, one-time state and logout", async t => {
    const prefix = provider.toUpperCase();
    const env = { [prefix + "_CLIENT_ID"]: "test", [prefix + "_CLIENT_SECRET"]: "secret" };
    const calls = [];
    const app = createAuth({
      env,
      db,
      send: async (url, init) => {
        calls.push({ url, init });
        if (init.method === "POST") return Response.json({ access_token: "mock" });
        if (provider === "yandex") {
          return Response.json({ id: "123", login: "masha", default_avatar_id: "123-456" });
        }
        return Response.json({ id: "123", username: "masha" });
      },
    });
    t.after(() => app.close());

    const probe = await app.inject({ method: "HEAD", url: "/auth/" + provider + "/login" });
    assert.equal(probe.statusCode, 404);
    assert.equal(probe.headers["set-cookie"], undefined);
    const start = await app.inject("/auth/" + provider + "/login");
    const params = new URL(start.headers.location).searchParams;
    assert.equal(params.get("scope"), provider === "yandex" ? "login:info login:avatar" : "identify");
    const state = params.get("state");
    assert.equal(params.get("redirect_uri"), origin + "/auth/" + provider + "/callback");
    assert.equal(start.cookies[0].value, state);
    const url = "/auth/" + provider + "/callback?code=example&state=" + state;
    const cookies = { oauth_state: state };
    const invalid = await app.inject(url);
    assert.equal(invalid.headers.location, origin + "/?login=failed");
    assert.equal(calls.length, 0);

    const head = await app.inject({ method: "HEAD", url, cookies });
    assert.equal(head.statusCode, 404);
    assert.equal(calls.length, 0);
    const callback = await app.inject({ url, cookies });
    assert.equal(callback.headers.location, origin + "/");
    assert.equal(calls[0].init.body.get("code"), "example");
    assert.equal(calls[1].init.headers.authorization, provider === "discord" ? "Bearer mock" : "OAuth mock");
    const repeated = await app.inject({ url, cookies });
    assert.equal(repeated.headers.location, origin + "/?login=failed");
    assert.equal(calls.length, 2);

    const session = callback.cookies.find(item => item.name === "session");
    assert.ok(session.httpOnly);
    const auth = { cookies: { session: session.value } };
    const check = await app.inject({ url: "/auth/session", method: "HEAD", ...auth });
    assert.equal(check.statusCode, 200);
    assert.equal(check.body, "");
    const getUser = async () => (await app.inject({ url: "/auth/session", ...auth })).json().user;
    const user = await getUser();
    assert.equal(user.name, "masha");
    assert.equal(user.provider, provider);
    const expectedAvatar = provider === "yandex"
      ? "https://avatars.yandex.net/get-yapic/123-456/islands-200"
      : null;
    assert.equal(user.avatarUrl, expectedAvatar);

    const logout = { method: "POST", url: "/auth/logout", ...auth };
    assert.equal((await app.inject(logout)).statusCode, 403);
    assert.equal((await app.inject({ ...logout, headers: { origin } })).statusCode, 204);
    assert.equal(await getUser(), null);
  });
}

function mockLogin(t) {
  const app = createAuth({
    db,
    env: {
      YANDEX_CLIENT_ID: "test", YANDEX_CLIENT_SECRET: "test",
      DISCORD_CLIENT_ID: "test", DISCORD_CLIENT_SECRET: "test",
    },
    send: async (url, init) => {
      if (init.method === "POST") return Response.json({ access_token: init.body.get("code") });
      const id = init.headers.authorization.split(" ")[1];
      if (url.includes("/account/status")) {
        return Response.json({ result: { account: { uid: Number(id), login: "native" } } });
      }
      return Response.json({ id, login: "yandex", username: "discord" });
    },
  });
  t.after(() => app.close());
  const request = (url, session, method = "GET") => app.inject({
    method, url, cookies: session ? { session } : {}, headers: { origin, "user-agent": "Firefox/134 Linux" },
  });
  async function oauth(provider, id, session, callbackSession = session) {
    const base = "/auth/" + provider;
    const start = session
      ? await request(base + "/link", session, "POST")
      : await request(base + "/login");
    const state = start.cookies[0].value;
    const response = await app.inject({
      url: base + "/callback?state=" + state + "&code=" + id,
      headers: { "user-agent": "Firefox/134 Linux" },
      cookies: { oauth_state: state, ...(callbackSession && { session: callbackSession }) },
    });
    return session ? response.headers.location : response.cookies.find(c => c.name === "session").value;
  }
  return { app, request, oauth };
}

for (const provider of ["discord", "yandex"]) {
  test("link from " + provider + " and revoke only owned sessions", async t => {
    const { request, oauth } = mockLogin(t);
    const other = provider === "discord" ? "yandex" : "discord";
    const primary = await oauth(provider, "owner");
    const stranger = await oauth(other, "stranger");
    assert.equal(await oauth(other, "linked", primary, stranger), origin + "/?login=failed");
    assert.equal(await oauth(other, "stranger", primary), origin + "/profile?link=taken");
    assert.equal(await oauth(other, "linked", primary), origin + "/profile?link=ok");
    const second = await oauth(other, "linked");
    const get = async token => (await request("/auth/session", token)).json();
    const profile = await get(primary);
    assert.equal(profile.accounts.length, 2);
    assert.equal(profile.user.id, (await get(second)).user.id);
    assert.equal(profile.sessions.length, 2);
    assert.equal(profile.sessions[0].current, true);
    assert.equal(profile.sessions[0].device, "Firefox · Linux");
    const path = "/auth/sessions/" + profile.sessions[1].id;
    await request(path, stranger, "DELETE");
    assert.ok((await get(second)).user);
    await request(path, primary, "DELETE");
    assert.equal((await get(second)).user, null);
    assert.ok((await get(primary)).user);
    const another = await oauth(other, "linked");
    await request("/auth/sessions/others", primary, "DELETE");
    assert.equal((await get(another)).user, null);
    assert.ok((await get(stranger)).user);
  });
}

test("desktop requires a valid Yandex session, a browser cookie and a single-use ticket", async t => {
  const { app, request, oauth } = mockLogin(t);
  const primary = await oauth("discord", "desktop-owner");
  await oauth("yandex", "787", primary);
  const start = await request("/auth/desktop/start", null, "POST");
  const payload = start.json();
  const finish = { method: "POST", url: "/auth/desktop/finish", headers: { origin }, payload,
    cookies: { desktop: start.cookies[0].value } };
  const approve = { method: "POST", url: "/auth/desktop/approve", payload };
  assert.equal((await app.inject(approve)).statusCode, 400);
  assert.equal((await app.inject(finish)).statusCode, 202);
  const headers = { authorization: "OAuth 787" };
  assert.equal((await app.inject({ ...approve, headers: { ...headers, origin } })).statusCode, 403);
  assert.equal((await app.inject({ ...approve, headers })).statusCode, 204);
  assert.equal((await app.inject({ ...approve, headers })).statusCode, 410);
  assert.equal((await app.inject({ ...finish, cookies: {} })).statusCode, 410);
  const results = await Promise.all([app.inject(finish), app.inject(finish)]);
  assert.deepEqual(results.map(r => r.statusCode).sort(), [200, 410]);
  const token = results.find(r => r.statusCode === 200).cookies.find(c => c.name === "session").value;
  const profile = (await request("/auth/session", token)).json();
  assert.equal(profile.user.id, (await request("/auth/session", primary)).json().user.id);
  assert.equal(profile.sessions[0].method, "desktop");
});

test("passkey enrollment requires session and login challenges expire after one attempt", async t => {
  const { request, app } = mockLogin(t);
  assert.equal((await request("/auth/passkeys/register/options", null, "POST")).statusCode, 401);
  const options = await request("/auth/passkeys/login/options", null, "POST");
  assert.equal(options.json().userVerification, "required");
  const verify = { url: "/auth/passkeys/login/verify", method: "POST", headers: { origin },
    cookies: { webauthn: options.cookies[0].value }, payload: { id: "unknown" } };
  assert.equal((await app.inject(verify)).statusCode, 401);
  assert.equal((await app.inject(verify)).statusCode, 401);
  assert.equal((await db.query("SELECT * FROM mashiro_auth.challenges WHERE challenge = $1",
    [options.json().challenge])).rowCount, 0);
});

test("primary identity changes presentation, and unlinking keeps the original profile", async t => {
  const { request, oauth } = mockLogin(t);
  const primary = await oauth("yandex", "unlink-root");
  const outsider = await oauth("discord", "unlink-outsider");
  assert.equal(await oauth("discord", "unlink-linked", primary), origin + "/profile?link=ok");
  const get = async token => (await request("/auth/session", token)).json();
  const original = await get(primary);
  const root = original.user.id;
  const discord = original.accounts.find(account => account.provider === "discord").id;
  const setPrimary = "/auth/accounts/" + discord + "/primary";
  assert.equal((await request(setPrimary, outsider, "POST")).statusCode, 404);
  assert.equal((await request("/auth/accounts/" + discord, outsider, "DELETE")).statusCode, 404);
  assert.equal((await request(setPrimary, primary, "POST")).statusCode, 204);
  const selected = await get(primary);
  assert.equal(selected.user.id, root);
  assert.equal(selected.user.primaryId, discord);
  assert.equal(selected.user.name, "discord");

  assert.equal((await request("/auth/accounts/" + root, primary, "DELETE")).statusCode, 204);
  const retained = await get(primary);
  assert.deepEqual(retained.accounts.map(account => account.id), [discord]);
  assert.equal(retained.user.id, root);
  assert.equal(retained.sessions[0].id, original.sessions[0].id);
  assert.equal((await request("/auth/accounts/" + discord, primary, "DELETE")).json().error, "last_login_method");

  const linkedLogin = await oauth("discord", "unlink-linked");
  const detachedLogin = await oauth("yandex", "unlink-root");
  assert.equal((await get(linkedLogin)).user.id, root);
  assert.notEqual((await get(detachedLogin)).user.id, root);
});

test("concurrent passkey and account removal leaves one way to sign in", async t => {
  const { oauth, request } = mockLogin(t);
  const session = await oauth("yandex", "concurrent-removal");
  const get = async () => (await request("/auth/session", session)).json();
  const { user } = await get();
  await db.query(`INSERT INTO mashiro_auth.passkeys (id, account_id, public_key, counter, device)
    VALUES ('test-removal-key', $1, $2, 0, 'test')`, [user.id, Buffer.alloc(0)]);

  const requests = ["/auth/accounts/" + user.id, "/auth/passkeys/test-removal-key"];
  const results = await Promise.all(requests.map(url => request(url, session, "DELETE")));
  assert.deepEqual(results.map(response => response.statusCode).sort(), [204, 409]);
  const remaining = await get();
  assert.equal(remaining.accounts.length + remaining.passkeys.length, 1);
  assert.equal(remaining.user.id, user.id);
});

test("auth requires HTTPS off loopback and limits ticket creation before inserting", async t => {
  assert.throws(() => createAuth({ db, env: { WEB_ORIGIN: "http://example.org" } }), /HTTPS/);
  let queries = 0;
  const app = createAuth({ db: { query: async () => { queries++; } }, env: {} });
  t.after(() => app.close());
  for (let i = 0; i <= 60; i++) {
    const res = await app.inject({ method: "POST", url: "/auth/desktop/start",
      headers: { origin, "x-forwarded-for": "192.0.2." + i } });
    assert.equal(res.headers["cache-control"], "no-store");
    assert.equal(res.statusCode, i < 60 ? 200 : 429);
    if (i === 60) assert.ok(Number(res.headers["retry-after"]) > 0);
  }
  assert.equal(queries, 60);
  assert.equal((await app.inject("/ready")).statusCode, 204);
  assert.equal((await app.inject("/auth/session")).statusCode, 200);
});

test("cancelling the desktop login invalidates its ticket", async t => {
  const app = createAuth({ db, env: {} });
  t.after(() => app.close());
  const start = await app.inject({ method: "POST", url: "/auth/desktop/start", headers: { origin } });
  const headers = { origin, cookie: start.headers["set-cookie"].split(";")[0] };
  const cancel = await app.inject({ method: "DELETE", url: "/auth/desktop", headers });
  assert.equal(cancel.statusCode, 204);
  const retry = await app.inject({ method: "POST", url: "/auth/desktop/finish", headers, payload: start.json() });
  assert.equal(retry.statusCode, 410);
});
