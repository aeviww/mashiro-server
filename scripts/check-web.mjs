// Run after a default production build. Uses temporary storage and an offline identity fixture.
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

const cwd = fileURLToPath(new URL("../", import.meta.url));
const dir = await mkdtemp(join(tmpdir(), "mashiro-check-"));
const port = Number(process.env.CHECK_WEB_PORT || 3000);
const origin = "http://127.0.0.1:" + port;
const env = { PATH: process.env.PATH, HOST: "127.0.0.1", PORT: String(port), MASHIRO_MONITOR_DIR: join(dir, "monitor"),
  WEB_ORIGIN: origin, DATA_DIR: dir, SHARE_TOKEN: "fixture" };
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

async function call(path, status, { method = "GET", headers = {}, body } = {}) {
  const res = await fetch(origin + path, {
    method, redirect: "error", signal: AbortSignal.timeout(8000),
    headers: { ...(body && { "content-type": "application/json" }), ...headers },
    body: body && JSON.stringify(body),
  });
  console.log(method, path, res.status);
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
  auth = createAuth({ db, env, send: async (url, opts) => {
    assert.equal(url, "https://api.music.yandex.net/account/status");
    assert.equal(opts.headers.authorization, "OAuth fixture");
    return Response.json({ result: { account: { uid: 7, displayName: "Tester" } } });
  } });
  await auth.listen({ host: env.HOST, port: 3002 });
  await start("apps/core/server.mjs", 3001, "/api/health");
  await start("apps/web/.output/server/index.mjs", port, "/api/health");

  const [theme] = await (await call("/api/v1/themes", 200)).json();
  for (const path of ["/", "/updates", "/updates?branch=v2", "/status", "/api/releases", "/api/status?period=7d", "/privacy", "/terms", "/addons", "/profile", "/theme", "/theme/create",
    "/theme/docs", "/theme/" + theme.id, "/api/v1/addons", "/share", "/share/"]) {
    await call(path, 200);
  }
  await call("/theme/unknown-test-item", 404);
  const post = { method: "POST", headers: { origin } };
  const draft = { name: "Fixture", description: "Test", volumeDisplay: "both", palette: theme.palette };
  await call("/auth/themes/publish", 401, { ...post, body: draft });
  await call("/auth/desktop/start", 403, { method: "POST" });
  const startLogin = await call("/auth/desktop/start", 200, post);
  const cookie = readCookie(startLogin, "desktop");
  const body = await startLogin.json();
  const finish = { method: "POST", headers: { origin, cookie }, body };
  await call("/auth/desktop/finish", 202, finish);
  const approve = { method: "POST", headers: { authorization: "OAuth fixture" }, body };
  await call("/auth/desktop/approve", 204, approve);
  await call("/auth/desktop/approve", 410, approve);
  const signedIn = await call("/auth/desktop/finish", 200, finish);
  const session = readCookie(signedIn, "session");
  const headers = { origin, cookie: session };
  const profile = await call("/auth/session", 200, { headers });
  assert.equal(profile.headers.get("cache-control"), "no-store");
  assert.ok((await profile.json()).user);
  const publish = { method: "POST", headers, body: draft };
  const { id } = await (await call("/auth/themes/publish", 201, publish)).json();
  assert.ok((await (await call("/api/v1/themes", 200)).json()).some(t => t.id === id));
  await call("/auth/logout", 204, { method: "POST", headers });
  await call("/auth/themes/publish", 401, { ...publish, body: { ...draft, name: "Revoked session" } });
} finally {
  for (const child of processes.reverse()) child.kill();
  await auth?.close();
  await db?.end();
  await pg?.stop();
  await rm(dir, { recursive: true, force: true });
}
