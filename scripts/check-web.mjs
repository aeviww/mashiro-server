// Run after a default production build. Other ports go to the build as API_PORT and AUTH_PORT,
// and here as CHECK_API_PORT and CHECK_AUTH_PORT. Uses temporary storage and an offline identity fixture.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as wait } from "node:timers/promises";
import { startPostgres } from "../apps/auth/db/local.mjs";
import { connect } from "../apps/auth/db/connect.mjs";
import { createAuth } from "../apps/auth/auth.mjs";
import { claimAdmin } from "../apps/auth/db/admins.mjs";

const cwd = fileURLToPath(new URL("../", import.meta.url));
const dir = await mkdtemp(join(tmpdir(), "mashiro-check-"));
const port = Number(process.env.CHECK_WEB_PORT || 3000);
const ports = { API_PORT: process.env.CHECK_API_PORT || "3001", AUTH_PORT: process.env.CHECK_AUTH_PORT || "3002" };
const origin = "http://127.0.0.1:" + port;
const env = { PATH: process.env.PATH, HOST: "127.0.0.1", PORT: String(port), MASHIRO_MONITOR_DIR: join(dir, "monitor"),
  WEB_ORIGIN: origin, ...ports, DATA_DIR: dir, SHARE_TOKEN: "fixture" };
const processes = [];
let pg, db, auth;

async function start(file, port, path) {
  const child = spawn(process.execPath, [file], { cwd, env, stdio: ["ignore", "ignore", "inherit"] });
  processes.push(child);
  for (let n = 0; n < 100; n++) {
    await wait(100);
    assert.equal(child.exitCode, null, file);
    const res = await fetch("http://127.0.0.1:" + port + path, { redirect: "error" }).catch(() => null);
    if (res?.ok) return;
  }
  throw new Error("Startup timeout " + file);
}

async function call(path, status, { method = "GET", headers = {}, body, redirect = "error" } = {}) {
  const res = await fetch(origin + path, {
    method, redirect, signal: AbortSignal.timeout(8000),
    headers: { ...(body && { "content-type": "application/json" }), ...headers },
    body: body && JSON.stringify(body),
  });
  console.log(method, path.split("?")[0], res.status);
  assert.equal(res.status, status);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  return res;
}

function readCookie(res, name) {
  const cookie = res.headers.getSetCookie().find(s => s.startsWith(name + "="));
  assert.ok(cookie?.includes("HttpOnly"));
  return cookie.split(";")[0];
}

try {
  pg = await startPostgres(join(dir, "pg"), Number(process.env.CHECK_PG_PORT || 55434));
  db = await connect(pg.connectionString);
  auth = createAuth({ db, env: { ...env, YANDEX_CLIENT_ID: "fixture", YANDEX_CLIENT_SECRET: "fixture" }, send: async (url, opts) => {
    if (url === "https://oauth.yandex.ru/token") {
      assert.equal(opts.body.get("code"), "fixture");
      return Response.json({ access_token: "fixture-profile-only" });
    }
    assert.equal(url, "https://login.yandex.ru/info?format=json");
    assert.equal(opts.headers.authorization, "OAuth fixture-profile-only");
    return Response.json({ id: "7", display_name: "Tester" });
  } });
  await auth.listen({ host: env.HOST, port: Number(ports.AUTH_PORT) });
  await start("apps/core/server.mjs", ports.API_PORT, "/api/health");
  await start(process.env.CHECK_WEB_BUILD || "apps/web/.output/server/index.mjs", port, "/api/health");

  const themes = await (await call("/api/v1/themes", 200)).json();
  const [theme] = themes;
  const bubble = themes.find(item => item.id === "bubble");
  assert.equal(bubble.design.layout.sidebar.mode, "icons");
  assert.equal(bubble.design.layout.sidebar.gear, false);
  assert.equal(bubble.design.layout.player.volume.read_only_percent, true);
  for (const path of ["/", "/updates", "/updates?branch=v2", "/status", "/site/releases", "/site/status?period=7d", "/privacy", "/terms", "/addons", "/profile", "/settings", "/friends", "/u/somebody", "/theme", "/theme/create",
    "/admin", "/theme/docs", "/theme/" + theme.id, "/theme/bubble", "/api/v1/addons", "/share", "/share/"]) {
    await call(path, 200);
  }
  await call("/theme/unknown-test-item", 404);
  for (const id of ["snow", "orbit", "rain", "petals", "fireflies"]) {
    await call("/themes/art-" + id + ".webp?v=2", 404);
  }
  const post = { method: "POST", headers: { origin } };
  const draft = { name: "Fixture", description: "Test", volumeDisplay: "both", palette: { ...theme.palette, background: [1, 2, 3] } };
  await call("/auth/themes/publish", 401, { ...post, body: draft });
  await call("/auth/desktop/start", 403, { method: "POST" });
  // The browser runs its own limited OAuth flow before it can link the app.
  const login = await call("/auth/yandex/login", 302, { redirect: "manual" });
  const oauth = new URL(login.headers.get("location")).searchParams;
  assert.equal(oauth.get("scope"), "login:info login:avatar");
  const signedIn = await call("/auth/yandex/callback?code=fixture&state=" + oauth.get("state"), 302, {
    redirect: "manual", headers: { cookie: readCookie(login, "oauth_state") },
  });
  const session = readCookie(signedIn, "session");
  const headers = { origin, cookie: session };
  const profile = await call("/auth/session", 200, { headers });
  assert.equal(profile.headers.get("cache-control"), "no-store");
  assert.ok((await profile.json()).user);
  const social = await (await call("/auth/profile", 200, { headers })).json();
  assert.equal(social.settings.visibility, "private");
  const pairing = await call("/auth/desktop/start", 200, { method: "POST", headers, body: { link: true } });
  const pairCookies = session + "; " + readCookie(pairing, "desktop");
  const { ticket, account } = await pairing.json();
  const pairTicket = { ticket };
  const pairFinish = { method: "POST", headers: { origin, cookie: pairCookies }, body: pairTicket };
  await call("/auth/desktop/finish", 202, pairFinish);
  assert.deepEqual(await (await call("/auth/app/connect/preview", 200, {
    method: "POST", body: pairTicket,
  })).json(), account);
  await call("/auth/app/connect", 400, {
    method: "POST", headers: { authorization: "OAuth old-music-token" }, body: pairTicket,
  });
  const paired = await (await call("/auth/app/connect", 200, { method: "POST", body: pairTicket })).json();
  assert.equal(paired.profile.handle, social.settings.handle);
  await call("/auth/desktop/finish", 200, pairFinish);
  const throughApp = await call("/auth/desktop/start", 200, post);
  const throughAppCookie = readCookie(throughApp, "desktop");
  const throughAppTicket = await throughApp.json();
  const approve = { method: "POST", headers: { authorization: "Bearer " + paired.loginToken }, body: throughAppTicket };
  await call("/auth/desktop/approve", 409, { ...approve, headers: { authorization: "Bearer " + paired.token } });
  await call("/auth/desktop/approve", 204, approve);
  await call("/auth/desktop/approve", 410, approve);
  const linkedLogin = await call("/auth/desktop/finish", 200, {
    method: "POST", headers: { origin, cookie: throughAppCookie }, body: throughAppTicket,
  });
  assert.deepEqual(await linkedLogin.json(), { pending: false });
  const throughAppSession = readCookie(linkedLogin, "session");
  const throughAppProfile = await call("/auth/profile", 200, { headers: { cookie: throughAppSession } });
  assert.equal((await throughAppProfile.json()).settings.handle, social.settings.handle);
  const { apps: [linkedApp] } = await (await call("/auth/profile", 200, { headers })).json();
  await call("/auth/profile/apps/" + linkedApp.id, 204, { method: "DELETE", headers });
  await call("/auth/app/collect", 401, { method: "POST", headers: { authorization: "Bearer " + paired.token }, body: {} });
  await call("/auth/profile", 401, { headers: { cookie: throughAppSession } });
  await call("/auth/users/" + social.settings.handle, 404);
  await call("/auth/profile", 200, { method: "POST", headers, body: { visibility: "public", listening: "public" } });
  const nextPairing = await call("/auth/desktop/start", 200, { method: "POST", headers, body: { link: true } });
  const nextTicket = (await nextPairing.json()).ticket;
  const app = { method: "POST", body: { ticket: nextTicket, device: "Windows" } };
  await call("/auth/app/connect", 403, { ...app, headers: { origin } });
  const { token } = await (await call("/auth/app/connect", 200, app)).json();
  const playing = { id: "1", title: "Song", artist: "Band",
    cover: "https://music-avatars.music.yandex.net/get-music-content/1/test/200x200" };
  await call("/auth/app/activity", 200, { method: "POST", headers: { authorization: "Bearer " + token }, body: { playing } });
  const { track } = await (await call("/auth/users/" + social.settings.handle, 200)).json();
  assert.equal(track.title, "Song");
  assert.equal(track.cover, playing.cover);
  const publish = { method: "POST", headers, body: draft };
  const { id } = await (await call("/auth/themes/publish", 201, publish)).json();
  const published = async () => (await (await call("/api/v1/themes", 200)).json()).some(t => t.id === id);
  assert.equal(await published(), false, "a new theme waits for the review");
  await call("/auth/themes/publish", 409, { ...publish, body: { ...draft, name: theme.name, palette: theme.palette, accent: theme.accent } });
  await call("/auth/admin/themes?status=pending", 404, { headers });
  await claimAdmin(db, social.settings.handle);
  assert.equal((await (await call("/auth/admin/themes?status=pending", 200, { headers })).json()).themes.length, 1);
  await call("/auth/admin/themes/" + id, 204, { method: "POST", headers, body: { status: "approved" } });
  assert.ok(await published());
  await call("/auth/logout", 204, { method: "POST", headers });
  await call("/auth/themes/publish", 401, { ...publish, body: { ...draft, name: "Revoked session" } });
} finally {
  for (const child of processes.reverse()) child.kill();
  await auth?.close();
  await db?.end();
  await pg?.stop();
  await rm(dir, { recursive: true, force: true });
}
