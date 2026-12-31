import test from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { catalogRoutes, themeCatalog } from "./routes.mjs";

test("native theme catalog contains only unique palettes", async t => {
  const app = Fastify();
  t.after(() => app.close());
  app.register(catalogRoutes);
  assert.deepEqual((await app.inject("/api/health")).json(), { status: "ok" });
  for (const url of ["/api/health", "/api/v1/addons", "/api/v1/themes"]) {
    const head = await app.inject({ url, method: "HEAD" });
    assert.equal(head.statusCode, 200);
    assert.equal(head.body, "");
  }
  const origin = "http://127.0.0.1:9000";
  const preflight = await app.inject({
    method: "OPTIONS", url: "/api/v1/themes", headers: { origin, "access-control-request-method": "GET" },
  });
  assert.equal(preflight.statusCode, 204);
  assert.equal(preflight.headers["access-control-allow-origin"], origin);
  assert.equal(preflight.headers["access-control-allow-methods"], "GET");
  const response = await app.inject("/api/v1/themes");
  assert.equal(response.statusCode, 200);
  const themes = response.json();
  assert.ok(themes.length > 0);
  const [first] = themes;
  assert.equal(themeCatalog.safeParse([first, first]).success, false);
  assert.equal(themeCatalog.safeParse([{ ...first, type: "preset" }]).success, false);
  first.palette.hover[0] = 256;
  assert.equal(themeCatalog.safeParse(themes).success, false);
  assert.equal((await app.inject("/api/v1/addons")).statusCode, 200);
});

test("publishing is authenticated, idempotent and survives a restart", async t => {
  const { mkdtemp, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dataDir = await mkdtemp(join(tmpdir(), "mashiro-themes-"));
  const origin = "https://themashiro.cv";
  const start = () => Fastify().register(catalogRoutes, {
    config: { dataDir, publicBase: origin },
    getUser: cookie => cookie ? { id: 42, name: "Пользователь" } : null,
  });
  let app = start();
  t.after(async () => {
    await app.close();
    await rm(dataDir, { recursive: true, force: true });
  });
  const url = "/api/v1/themes";
  const [first] = (await app.inject(url)).json();
  const payload = { name: "<my theme>", description: "Описание", accent: [4, 5, 6], volumeDisplay: "both", palette: first.palette };
  const publish = { method: "POST", url: "/auth/themes/publish", payload, headers: { origin } };
  assert.equal((await app.inject(publish)).statusCode, 401);
  publish.headers.cookie = "session=test";
  assert.equal((await app.inject({ ...publish, headers: { origin: "https://example.org" } })).statusCode, 403);
  assert.equal((await app.inject({ ...publish, payload: { ...payload, author: "fake" } })).statusCode, 400);
  assert.equal((await app.inject({ ...publish, payload: { ...payload, volumeDisplay: "wrong" } })).statusCode, 400);
  const responses = await Promise.all([app.inject(publish), app.inject(publish)]);
  assert.equal(responses[0].statusCode, 201);
  assert.equal(responses[0].json().id, responses[1].json().id);
  await app.close();
  app = start();
  const items = (await app.inject(url)).json().filter(item => item.author);
  assert.equal(items.length, 1);
  assert.equal(items[0].volumeDisplay, "both");
  assert.equal(items[0].author, "Пользователь");
  assert.equal(items[0].name, payload.name);
  assert.equal(items[0].authorKey, items[0].id);
  assert.equal(items[0].owner, undefined);
});
