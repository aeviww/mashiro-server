import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { after, before } from "node:test";
import { connect } from "./db/connect.mjs";
import { expire } from "./db/social.mjs";
import { startPostgres } from "./db/local.mjs";
import { trackCoverUrl } from "./yandex.mjs";
import { createAuth } from "./auth.mjs";
import { hash, randomToken } from "./tokens.mjs";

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

function mockLogin(t, extra) {
  const app = createAuth({
    db,
    env: {
      YANDEX_CLIENT_ID: "test", YANDEX_CLIENT_SECRET: "test",
      DISCORD_CLIENT_ID: "test", DISCORD_CLIENT_SECRET: "test", ...extra,
    },
    send: async (url, init) => {
      if (init.method === "POST") {
        assert.ok(["https://oauth.yandex.ru/token", "https://discord.com/api/oauth2/token"].includes(url));
        return Response.json({ access_token: init.body.get("code") });
      }
      assert.ok(["https://login.yandex.ru/info?format=json", "https://discord.com/api/v10/users/@me"].includes(url));
      return Response.json({ id: init.headers.authorization.split(" ")[1], login: "yandex", username: "discord" });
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
    assert.equal(await oauth(other, "stranger", primary), origin + "/settings?link=taken&provider=" + other);
    assert.equal(await oauth(other, "linked", primary), origin + "/settings?link=ok&provider=" + other);
    // One account of each kind per profile, checked before leaving the site and again on return.
    for (const kind of [provider, other]) {
      const again = await request("/auth/" + kind + "/link", primary, "POST");
      assert.equal(again.statusCode, 409);
      assert.equal(again.json().error, "provider_linked");
    }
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

async function pair(app, session, fields = {}) {
  const start = await app.inject({ method: "POST", url: "/auth/desktop/start",
    headers: { origin }, cookies: { session }, payload: { link: true } });
  assert.equal(start.statusCode, 200, start.body);
  const { ticket } = start.json();
  const connected = await app.inject({ method: "POST", url: "/auth/app/connect", payload: { ticket, ...fields } });
  assert.equal(connected.statusCode, 200, connected.body);
  return connected.json();
}

async function legacyDevice(handle) {
  const token = randomToken();
  await db.query(`INSERT INTO mashiro_auth.app_tokens (token_hash, account_id, device)
    SELECT $1, account_id, 'Linux' FROM mashiro_auth.profiles WHERE handle = $2`, [hash(token), handle]);
  return token;
}

test("desktop login requires a dedicated device key, a browser cookie and a single-use ticket", async t => {
  const { app, request, oauth } = mockLogin(t);
  const primary = await oauth("discord", "desktop-owner");
  const paired = await pair(app, primary);
  const start = await request("/auth/desktop/start", null, "POST");
  const payload = start.json();
  const finish = { method: "POST", url: "/auth/desktop/finish", headers: { origin }, payload,
    cookies: { desktop: start.cookies[0].value } };
  const approve = { method: "POST", url: "/auth/desktop/approve", payload };
  assert.equal((await app.inject(approve)).statusCode, 401);
  assert.equal((await app.inject(finish)).statusCode, 202);
  assert.equal((await app.inject({ ...approve, headers: { authorization: "OAuth old-music-token" } })).statusCode, 401);
  assert.equal((await app.inject({ ...approve, payload: { ...payload, appToken: paired.token } })).statusCode, 400);
  assert.equal((await app.inject({ ...approve, headers: { authorization: "Bearer " + paired.token } })).statusCode, 409);
  assert.notEqual(paired.token, paired.loginToken);
  const headers = { authorization: "Bearer " + paired.loginToken };
  assert.equal((await app.inject({ method: "POST", url: "/auth/app/collect", headers, payload: {} })).statusCode, 401);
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
  assert.equal(await oauth("discord", "unlink-linked", primary), origin + "/settings?link=ok&provider=discord");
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

test("two link attempts in parallel leave one account of a kind", async t => {
  const { app, request, oauth } = mockLogin(t);
  const primary = await oauth("discord", "parallel-owner");
  const states = [];
  for (let i = 0; i < 2; i++) states.push((await request("/auth/yandex/link", primary, "POST")).cookies[0].value);
  const results = await Promise.all(states.map((state, i) => app.inject({
    url: "/auth/yandex/callback?state=" + state + "&code=parallel-" + i,
    cookies: { oauth_state: state, session: primary },
  })));
  assert.deepEqual(results.map(r => new URL(r.headers.location).searchParams.get("link")).sort(), ["exists", "ok"]);
  assert.equal((await request("/auth/session", primary)).json().accounts.length, 2);
});

function social(t, env) {
  const mock = mockLogin(t, env);
  const web = (method, url, session, payload) => mock.app.inject({
    method, url, payload, headers: { origin }, cookies: session ? { session } : {},
  });
  const native = (url, authorization, payload, method = "POST") =>
    mock.app.inject({ method, url, payload, headers: authorization ? { authorization } : {} });
  async function person(id) {
    const session = await mock.oauth("yandex", String(id));
    const { settings } = (await web("GET", "/auth/profile", session)).json();
    return { session, handle: settings.handle, settings };
  }
  const save = async (who, payload) => {
    const response = await web("POST", "/auth/profile", who.session, payload);
    assert.equal(response.statusCode, 200, response.body);
  };
  const view = async (who, viewer, query = "") => {
    const response = await web("GET", "/auth/users/" + who.handle + query, viewer?.session);
    return response.statusCode === 200 ? response.json() : response.statusCode;
  };
  return { ...mock, web, native, person, save, view };
}
const track = { id: "42", title: "Song", artist: "Band", albumId: "7",
  cover: "https://avatars.yandex.net/get-music-content/1/cover/200x200" };
const open = { visibility: "public", online: "public", listening: "public", history: "public", stats: "public" };

test("pairing previews an authenticated site profile and consumes its ticket exactly once", async t => {
  const { app, person, web, native, save } = social(t);
  const site = await person(9061);
  const other = await person(9062);
  const old = await legacyDevice(site.handle);
  const foreign = await legacyDevice(other.handle);
  await save(site, { displayName: "Маша" });
  assert.equal((await web("POST", "/auth/desktop/start", null, { link: true })).statusCode, 401);
  const start = await web("POST", "/auth/desktop/start", site.session, { link: true });
  const { ticket, account } = start.json();
  assert.deepEqual(account, { handle: site.handle, name: "Маша" });
  const desktop = start.cookies.find(cookie => cookie.name === "desktop").value;
  const finish = (session, browser = desktop) => app.inject({ method: "POST", url: "/auth/desktop/finish",
    headers: { origin }, cookies: { desktop: browser, session }, payload: { ticket } });
  const staleCancel = await app.inject({ method: "DELETE", url: "/auth/desktop",
    headers: { origin }, cookies: { desktop }, payload: { ticket: "b".repeat(43) } });
  assert.equal(staleCancel.headers["set-cookie"], undefined);
  assert.equal((await finish(site.session)).statusCode, 202);
  assert.equal((await finish(other.session)).statusCode, 410);
  assert.equal((await finish(site.session, randomToken())).statusCode, 410);
  const preview = (value = ticket) => native("/auth/app/connect/preview", undefined, { ticket: value });
  assert.equal((await preview("b".repeat(43))).statusCode, 410);
  assert.equal((await preview("b".repeat(42) + "\n")).statusCode, 400);
  assert.deepEqual((await preview()).json(), account);
  assert.deepEqual((await preview()).json(), account, "preview does not consume the ticket");
  assert.equal((await web("POST", "/auth/app/connect/preview", site.session, { ticket })).statusCode, 403);
  assert.equal((await native("/auth/app/connect/preview", "OAuth old-music-token", { ticket })).statusCode, 400);
  assert.equal((await native("/auth/app/connect", "OAuth old-music-token", { ticket })).statusCode, 400);
  assert.equal((await native("/auth/app/connect", undefined, { ticket, uid: 42 })).statusCode, 400);
  assert.equal((await native("/auth/app/connect", undefined, { ticket, yandexToken: "old-music-token" })).statusCode, 400);
  assert.equal((await native("/auth/desktop/approve", "Bearer " + old, { ticket })).statusCode, 409);

  const approve = () => native("/auth/app/connect", undefined, { ticket, previousToken: old });
  const results = await Promise.all([approve(), approve()]);
  assert.deepEqual(results.map(result => result.statusCode).sort(), [200, 410]);
  const paired = results.find(result => result.statusCode === 200).json();
  assert.equal(paired.profile.handle, site.handle);
  assert.equal(paired.profile.name, "Маша");
  const { rows: [keys] } = await db.query(`SELECT token_hash, login_token_hash, desktop_subject FROM mashiro_auth.app_tokens
    WHERE token_hash = $1`, [hash(paired.token)]);
  assert.deepEqual(keys, { token_hash: hash(paired.token), login_token_hash: hash(paired.loginToken), desktop_subject: null });
  assert.equal((await preview()).statusCode, 410);
  assert.equal((await finish(site.session)).json().pending, false);
  assert.equal((await finish(site.session)).statusCode, 410);
  assert.equal((await native("/auth/app/collect", "Bearer " + old, {})).statusCode, 401);
  assert.equal((await native("/auth/desktop/approve", "Bearer " + paired.loginToken, { ticket })).statusCode, 410);

  async function browserLogin() {
    const start = await web("POST", "/auth/desktop/start");
    const browser = start.cookies.find(cookie => cookie.name === "desktop").value;
    const body = start.json();
    const approve = await native("/auth/desktop/approve", "Bearer " + paired.loginToken, body);
    const finish = (session) => app.inject({ method: "POST", url: "/auth/desktop/finish",
      headers: { origin }, cookies: { desktop: browser, session }, payload: body });
    return { approve, finish, body };
  }
  const swapped = await browserLogin();
  assert.equal(swapped.approve.statusCode, 204);
  assert.equal((await swapped.finish(other.session)).statusCode, 410, "does not replace another authenticated account");
  assert.equal((await web("POST", "/auth/desktop/start", site.session)).statusCode, 409);
  const pairedLogin = await browserLogin();
  assert.equal(pairedLogin.approve.statusCode, 204);
  const browserSession = (await pairedLogin.finish()).cookies.find(cookie => cookie.name === "session").value;
  assert.equal((await web("GET", "/auth/profile", browserSession)).json().settings.handle, site.handle);
  const pendingLogin = await browserLogin();
  assert.equal(pendingLogin.approve.statusCode, 204);

  const settings = (await web("GET", "/auth/profile", site.session)).json();
  assert.equal(settings.apps.length, 1);
  assert.equal(settings.apps[0].canSignIn, true);
  assert.equal((await web("GET", "/auth/session", site.session)).json().accounts.length, 1);
  const path = "/auth/profile/apps/" + settings.apps[0].id;
  await web("DELETE", path, other.session);
  assert.equal((await native("/auth/app/collect", "Bearer " + paired.token, {})).statusCode, 200);
  await web("POST", "/auth/profile", site.session, { history: "me" });
  const played = { ...track, id: "906100" };
  const activity = { listened: [{ track: played, seconds: 40, counted: true }] };
  assert.equal((await native("/auth/app/activity", "Bearer " + paired.token, activity)).statusCode, 200);
  assert.equal((await web("DELETE", path, site.session)).statusCode, 204);
  assert.equal((await native("/auth/app/collect", "Bearer " + paired.token, {})).statusCode, 401);
  assert.equal((await web("GET", "/auth/profile", browserSession)).statusCode, 401);
  assert.equal((await pendingLogin.finish()).statusCode, 410);
  assert.equal((await native("/auth/desktop/approve", "Bearer " + paired.loginToken, pendingLogin.body)).statusCode, 401);
  assert.equal((await web("GET", "/auth/profile", site.session)).json().page.history[0].track.id, played.id);

  const reconnect = await pair(app, site.session, { previousToken: foreign });
  assert.equal((await native("/auth/app/collect", "Bearer " + foreign, {})).statusCode, 200,
    "pairing one account never revokes a different account's device");
  const appToken = "Bearer " + reconnect.token;
  assert.equal((await native("/auth/app", appToken, undefined, "DELETE")).statusCode, 204);
  assert.equal((await web("GET", "/auth/profile", site.session)).json().apps.length, 0);

  const pending = await web("POST", "/auth/desktop/start", site.session, { link: true });
  await web("POST", "/auth/logout", site.session);
  assert.equal((await preview(pending.json().ticket)).statusCode, 410);
  assert.equal((await native("/auth/app/connect", undefined, { ticket: pending.json().ticket })).statusCode, 410);
});

test("expired, cancelled and superseded pairing tickets never issue keys", async t => {
  const { app, person, web, native } = social(t);
  const site = await person(9081);
  const start = cookies => app.inject({ method: "POST", url: "/auth/desktop/start", headers: { origin },
    cookies: { session: site.session, ...cookies }, payload: { link: true } });
  const redeem = ticket => native("/auth/app/connect", undefined, { ticket });
  const preview = ticket => native("/auth/app/connect/preview", undefined, { ticket });
  const expired = await start();
  await db.query("UPDATE mashiro_auth.challenges SET expires_at = now() WHERE challenge = $1", [hash(expired.json().ticket)]);
  assert.equal((await preview(expired.json().ticket)).statusCode, 410);
  assert.equal((await redeem(expired.json().ticket)).statusCode, 410);
  const first = await start();
  const second = await start({ desktop: first.cookies[0].value });
  assert.equal((await redeem(first.json().ticket)).statusCode, 410);
  assert.equal((await preview(second.json().ticket)).statusCode, 200);
  await app.inject({ method: "DELETE", url: "/auth/desktop", headers: { origin },
    cookies: { desktop: second.cookies[0].value }, payload: { ticket: second.json().ticket } });
  assert.equal((await redeem(second.json().ticket)).statusCode, 410);
  const inactive = await pair(app, site.session);
  await db.query("UPDATE mashiro_auth.app_tokens SET used_at = now() - interval '91 days' WHERE token_hash = $1", [hash(inactive.token)]);
  const login = await web("POST", "/auth/desktop/start");
  assert.equal((await native("/auth/desktop/approve", "Bearer " + inactive.loginToken, login.json())).statusCode, 401);
  assert.equal((await native("/auth/app/collect", "Bearer " + inactive.token, {})).statusCode, 401);
});

test("re-pairing from a device-backed browser keeps that session and revokes both old keys", async t => {
  const { app, person, web, native } = social(t);
  const site = await person(9082);
  const old = await pair(app, site.session);
  const start = await web("POST", "/auth/desktop/start");
  assert.equal((await native("/auth/app/connect", undefined, start.json())).statusCode, 410,
    "a browser login ticket cannot be redeemed for device keys");
  assert.equal((await native("/auth/desktop/approve", "Bearer " + old.loginToken, start.json())).statusCode, 204);
  const signedIn = await app.inject({ method: "POST", url: "/auth/desktop/finish", headers: { origin },
    cookies: { desktop: start.cookies[0].value }, payload: start.json() });
  assert.equal(signedIn.statusCode, 200);
  const session = signedIn.cookies.find(cookie => cookie.name === "session").value;
  const current = await pair(app, session, { previousToken: old.token });
  assert.equal(current.profile.handle, site.handle);
  assert.ok((await web("GET", "/auth/session", session)).json().user);
  assert.equal((await native("/auth/app/collect", "Bearer " + old.token, {})).statusCode, 401);
  const next = await web("POST", "/auth/desktop/start");
  assert.equal((await native("/auth/desktop/approve", "Bearer " + old.loginToken, next.json())).statusCode, 401);
  assert.equal((await native("/auth/desktop/approve", "Bearer " + current.loginToken, next.json())).statusCode, 204);
});

test("a new profile is private, collects nothing and hides the provider name", async t => {
  const { person, view, save } = social(t);
  const owner = await person(9001);
  const stranger = await person(9002);
  assert.deepEqual(owner.settings, { handle: owner.handle, displayName: null, bio: "", showAvatar: false,
    visibility: "private", online: "off", listening: "off", history: "off", stats: "off" });
  assert.equal(await view(owner, null), 404);
  assert.equal(await view(owner, stranger), 404);
  await save(owner, { visibility: "public" });
  const page = await view(owner, null);
  assert.equal(page.name, "@" + owner.handle);
  assert.equal(page.avatarUrl, null);
  for (const key of ["online", "seenAt", "track", "history", "stats"]) assert.ok(!(key in page), key);
  assert.ok(!JSON.stringify(page).includes("yandex"));
});

test("profile settings are validated and handles are unique", async t => {
  const { person, web, save, view } = social(t);
  const first = await person(9011);
  const second = await person(9012);
  assert.equal((await web("GET", "/auth/profile")).statusCode, 401);
  assert.equal((await web("POST", "/auth/profile", null, { bio: "" })).statusCode, 401);
  for (const bad of [{}, { handle: "A" }, { handle: "admin" }, { bio: "x".repeat(201) }, { online: "everyone" },
    { displayName: "a\u202eb" }, { account_id: 1 }, { visibility: "off" }, { showAvatar: 1 }]) {
    assert.equal((await web("POST", "/auth/profile", first.session, bad)).statusCode, 400, JSON.stringify(bad));
  }
  await save(first, { handle: "first_one", displayName: " Маша ", bio: "Привет", visibility: "public" });
  const taken = await web("POST", "/auth/profile", second.session, { handle: "first_one" });
  assert.equal(taken.statusCode, 409);
  const page = await view({ handle: "first_one" });
  assert.equal(page.name, "Маша");
  assert.equal(page.bio, "Привет");
});

test("the app reports only what is allowed, and each viewer sees only their level", async t => {
  const { app, person, native, web, save, view } = social(t);
  const owner = await person(9021);
  const friend = await person(9022);
  const stranger = await person(9023);
  assert.equal((await native("/auth/app/connect")).statusCode, 400);
  assert.equal((await native("/auth/app/connect", "OAuth broken")).statusCode, 400);
  const browser = await web("POST", "/auth/app/connect", owner.session, {});
  assert.equal(browser.statusCode, 403);
  const connected = await pair(app, owner.session, { device: "Windows" });
  assert.equal(connected.handle, owner.handle);
  assert.deepEqual(connected.collected, { online: false, listening: false, history: false, stats: false });
  const bearer = "Bearer " + connected.token;
  const report = payload => native("/auth/app/activity", bearer, payload);
  const listened = [{ track, seconds: 60, counted: true }, { track, seconds: 5, counted: false }];

  // Nothing is stored before the kinds are turned on.
  assert.equal((await report({ playing: track, listened })).statusCode, 200);
  assert.equal((await db.query("SELECT 1 FROM mashiro_auth.plays WHERE track->>'id' = '42'")).rowCount, 0);
  assert.equal((await db.query("SELECT 1 FROM mashiro_auth.listening_days WHERE artist = 'Band'")).rowCount, 0);

  assert.equal((await native("/auth/app/collect", bearer, { online: "yes" })).statusCode, 400);
  const on = (await native("/auth/app/collect", bearer,
    { online: true, listening: true, history: true, stats: true })).json();
  assert.equal(on.visibility, "private");
  assert.ok(Object.values(on.collected).every(Boolean));
  await report({ playing: track, listened });
  const own = (await web("GET", "/auth/profile", owner.session)).json();
  assert.equal(own.settings.listening, "me");
  assert.equal(own.apps[0].device, "Windows");
  assert.equal(own.page.online, true);
  assert.equal(own.page.track.title, "Song");
  assert.equal(own.page.history.length, 1);
  assert.deepEqual(own.page.stats.artists, [{ artist: "Band", seconds: 65, plays: 1 }]);
  assert.equal(await view(owner, stranger), 404);

  // The profile is open, but the activity is still only for its owner.
  await save(owner, { visibility: "public" });
  assert.ok(!("track" in await view(owner, stranger)));
  await save(owner, { listening: "friends", history: "public" });
  assert.equal((await web("POST", "/auth/friends/" + owner.handle, friend.session)).statusCode, 204);
  assert.ok(!("track" in await view(owner, friend)), "a request alone opens nothing");
  assert.equal((await web("POST", "/auth/friends/" + friend.handle, owner.session)).statusCode, 204);
  const seen = await view(owner, friend);
  assert.equal(seen.relation, "friend");
  assert.equal(seen.track.title, "Song");
  assert.ok(!("stats" in seen));
  const outside = await view(owner, stranger);
  assert.ok(!("track" in outside) && !("online" in outside));
  assert.equal(outside.history.length, 1);
  assert.ok(!("track" in await view(owner, owner, "?as=none")), "owner previews the public page");
  assert.ok("track" in await view(owner, owner, "?as=friend"));
  assert.equal((await view(owner, stranger, "?as=friend")).track, undefined);

  const alternateCover = "//avatars.mds.yandex.net/get-music-content/1/cover/%%";
  const newPlays = Array.from({ length: 10 }, (_, index) => ({
    track: { ...track, id: String(100 + index), cover: alternateCover },
    seconds: 45,
    counted: true,
  }));
  assert.equal((await report({ playing: newPlays.at(-1).track, listened: newPlays })).statusCode, 200);
  const newest = ["109", "108", "107", "106", "105", "104", "103"];
  for (const profile of [(await web("GET", "/auth/profile", owner.session)).json().page,
    await view(owner, stranger, "?limit=20&offset=7")]) {
    assert.deepEqual(profile.history.map(item => item.track.id), newest);
    for (const { track } of profile.history) {
      assert.equal(track.cover, "https://avatars.mds.yandex.net/get-music-content/1/cover/200x200");
    }
  }
  assert.equal((await view(owner, friend)).track.cover,
    "https://avatars.mds.yandex.net/get-music-content/1/cover/200x200");

  // Plays saved without a cover get it once the app reports the same track again.
  const bare = { ...track, id: "200", cover: null };
  await report({ playing: null, listened: [{ track: bare, seconds: 45, counted: true }] });
  const lastPlay = async () => (await view(owner, stranger)).history[0].track;
  assert.equal((await lastPlay()).cover, null);
  const fresh = "https://music-avatars.music.yandex.net/get-music-content/1/cover/200x200";
  await report({ playing: { ...bare, cover: fresh } });
  assert.deepEqual(await lastPlay(), { ...bare, cover: fresh, albumId: bare.albumId ?? null });

  // Files, foreign covers and impossible durations are refused.
  for (const bad of [{ playing: { ...track, id: "local:C:/music.mp3" } }, { listened: [{ track, seconds: 99999 }] },
    { listened: "x" }, { listened: Array(51).fill(listened[0]) }]) {
    assert.equal((await report(bad)).statusCode, 400);
  }
  await report({ playing: { ...track, cover: "https://example.com/pixel.png" } });
  assert.equal((await view(owner, friend)).track.cover, null);
  await report({ playing: null });
  assert.ok(!("track" in await view(owner, friend)));

  // Turning a kind off erases it, on the site or in the app.
  await save(owner, { history: "off" });
  await native("/auth/app/collect", bearer, { stats: false });
  await save(owner, { history: "me", stats: "me" });
  const cleared = (await web("GET", "/auth/profile", owner.session)).json().page;
  assert.deepEqual(cleared.history, []);
  assert.deepEqual(cleared.stats, { days: [], artists: [] });

  await report({ listened });
  assert.equal((await web("DELETE", "/auth/profile/data/unknown", owner.session)).statusCode, 404);
  assert.equal((await web("DELETE", "/auth/profile/data/all", owner.session)).statusCode, 204);
  assert.deepEqual((await web("GET", "/auth/profile", owner.session)).json().page.history, []);

  // A revoked app cannot write any more; a stranger cannot revoke it.
  const id = own.apps[0].id;
  await web("DELETE", "/auth/profile/apps/" + id, stranger.session);
  assert.equal((await report({})).statusCode, 200);
  await web("DELETE", "/auth/profile/apps/" + id, owner.session);
  assert.equal((await report({})).statusCode, 401);
  const next = "Bearer " + (await pair(app, owner.session)).token;
  assert.equal((await native("/auth/app", next, undefined, "DELETE")).statusCode, 204);
  assert.equal((await native("/auth/app", next, undefined, "DELETE")).statusCode, 401);
});

test("unlinking Yandex revokes legacy keys but not devices explicitly paired to the site profile", async t => {
  const { app, person, native, oauth, web } = social(t);
  const owner = await person(9031);
  await oauth("discord", "app-discord", owner.session);
  const token = await legacyDevice(owner.handle);
  const paired = await pair(app, owner.session);
  const { accounts } = (await web("GET", "/auth/session", owner.session)).json();
  const yandex = accounts.find(account => account.provider === "yandex").id;
  assert.equal((await web("DELETE", "/auth/accounts/" + yandex, owner.session)).statusCode, 204);
  assert.equal((await native("/auth/app/activity", "Bearer " + token, {})).statusCode, 401);
  assert.equal((await native("/auth/app/activity", "Bearer " + paired.token, {})).statusCode, 200);
});

test("friends: requests, privacy of closed profiles and removal", async t => {
  const { person, web, save, view } = social(t);
  const a = await person(9041);
  const b = await person(9042);
  const list = async who => (await web("GET", "/auth/friends", who.session)).json();
  const add = (who, target) => web("POST", "/auth/friends/" + target, who.session);
  assert.equal((await add(a, b.handle)).statusCode, 404, "a private profile looks like a missing one");
  assert.equal((await add(a, "no_such_user")).statusCode, 404);
  assert.equal((await add(a, a.handle)).statusCode, 404);
  await save(b, { visibility: "friends", bio: "для своих", online: "public" });
  const stub = await view(b, a);
  assert.equal(stub.limited, true);
  assert.equal(stub.bio, "");
  assert.ok(!("online" in stub));
  await add(a, b.handle);
  assert.equal((await list(a)).outgoing[0].handle, b.handle);
  assert.equal((await list(b)).incoming[0].handle, a.handle);
  assert.equal((await view(a, b)).relation, "incoming", "the person asking shows who they are");
  assert.equal((await view(a, b)).limited, true);
  await add(a, b.handle);
  assert.equal((await list(b)).friends.length, 0, "repeating a request does not accept it");
  await add(b, a.handle);
  assert.equal((await list(a)).friends[0].online, false);
  assert.equal((await view(b, a)).bio, "для своих");
  await web("DELETE", "/auth/friends/" + b.handle, a.session);
  assert.equal((await view(b, a)).limited, true);
  assert.deepEqual((await list(b)).friends, []);
});

test("old activity expires", async t => {
  const { person, save } = social(t);
  const owner = await person(9051);
  await save(owner, open);
  const { rows: [{ account_id: id }] } = await db.query(
    "SELECT account_id FROM mashiro_auth.profiles WHERE handle = $1", [owner.handle]);
  await db.query(`INSERT INTO mashiro_auth.plays (account_id, track, played_at)
    VALUES ($1, '{}', now() - interval '91 days'), ($1, '{}', now())`, [id]);
  await db.query("UPDATE mashiro_auth.profiles SET seen_at = now() - interval '31 days' WHERE account_id = $1", [id]);
  await expire(db);
  assert.equal((await db.query("SELECT 1 FROM mashiro_auth.plays WHERE account_id = $1", [id])).rowCount, 1);
  assert.equal((await db.query("SELECT seen_at FROM mashiro_auth.profiles WHERE account_id = $1", [id])).rows[0].seen_at, null);
});

test("the app learns the name from the site and gets a pass for one device", async t => {
  const { createPublicKey, verify } = await import("node:crypto");
  const seed = Buffer.alloc(32, 7).toString("base64url");
  const { app, person, native, save, web } = social(t, { TOGETHER_SEED: seed });
  const owner = await person(9061);
  await save(owner, { displayName: "Лена" });
  const connected = await pair(app, owner.session);
  assert.equal(connected.profile.handle, owner.handle);
  assert.equal(connected.profile.name, "Лена");
  const bearer = "Bearer " + connected.token;
  assert.equal((await native("/auth/app/together", bearer, { key: "short" })).statusCode, 400);
  const key = "ab".repeat(32);
  const { pass } = (await native("/auth/app/together", bearer, { key })).json();
  const [body, signature] = pass.split(".");
  const { publicKey } = (await import("./pass.mjs")).passes(seed);
  const spki = Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), Buffer.from(publicKey, "base64url")]);
  assert.ok(verify(null, Buffer.from(body), createPublicKey({ key: spki, format: "der", type: "spki" }), Buffer.from(signature, "base64url")));
  const claims = JSON.parse(Buffer.from(body, "base64url"));
  assert.equal(claims.key, key);
  assert.equal(claims.name, "Лена");
  assert.equal(claims.avatar, null, "the picture is sent only when asked for");
  assert.ok(claims.exp * 1000 > Date.now());
  assert.deepEqual((await web("GET", "/auth/together-key")).json(), { key: publicKey });
  for (const path of ["/auth/together-key", "/auth/profile", "/auth/friends", "/auth/users/" + owner.handle]) {
    const head = await web("HEAD", path, owner.session);
    assert.equal(head.statusCode, 200, path);
    assert.equal(head.body, "");
  }
});

test("without a signing key rooms keep working the old way", async t => {
  const { app, person, native } = social(t);
  const owner = await person(9062);
  const { token } = await pair(app, owner.session);
  assert.equal((await native("/auth/app/together", "Bearer " + token, { key: "ab".repeat(32) })).statusCode, 503);
});

test("the administrator stays the same account when the handle changes hands", async t => {
  const { claimAdmin } = await import("./db/admins.mjs");
  const { person, web, save } = social(t);
  const first = await person(9071);
  const second = await person(9072);
  const admin = async who => (await web("GET", "/auth/session", who.session)).json().user.admin;
  await claimAdmin(db, first.handle);
  assert.equal(await admin(first), true);
  await save(first, { handle: "renamed_admin" });
  await save(second, { handle: first.handle });
  await claimAdmin(db, first.handle);
  assert.equal(await admin(second), false);
  assert.equal(await admin(first), true);
});

test("covers come from the Yandex image hosts only", () => {
  for (const host of ["avatars.yandex.net", "avatars.mds.yandex.net", "music-avatars.music.yandex.net"]) {
    assert.equal(trackCoverUrl(host + "/get-music-content/1/a/%%"), `https://${host}/get-music-content/1/a/200x200`);
  }
  for (const bad of ["example.com/a/%%", "http://avatars.yandex.net/a", "https://avatars.yandex.net/", null]) {
    assert.equal(trackCoverUrl(bad), null);
  }
});
