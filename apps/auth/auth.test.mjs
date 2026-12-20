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
