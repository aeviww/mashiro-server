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
  const themes = response.json().filter(theme => !theme.authorKey);
  assert.ok(themes.length > 0);
  assert.ok(themes.every(theme => theme.author === "aevi"));
  assert.ok(themeCatalog.safeParse(themes).success);
  const [first] = themes;
  assert.equal(themeCatalog.safeParse([first, first]).success, false);
  assert.equal(themeCatalog.safeParse([{ ...first, type: "preset" }]).success, false);
  first.palette.hover[0] = 256;
  assert.equal(themeCatalog.safeParse(themes).success, false);
  assert.equal((await app.inject("/api/v1/addons")).statusCode, 200);
});

test("publishing is authenticated, reviewed, idempotent and survives a restart", async t => {
  const { mkdtemp, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dataDir = await mkdtemp(join(tmpdir(), "mashiro-themes-"));
  const origin = "https://themashiro.cv";
  const start = () => Fastify().register(catalogRoutes, {
    config: { dataDir, publicBase: origin },
    getUser: cookie => ({ "session=test": { id: 42, name: "Пользователь" }, "session=other": { id: 43, name: "Другой" },
      "session=admin": { id: 1, name: "Админ", admin: true } })[cookie] ?? null,
  });
  let app = start();
  t.after(async () => {
    await app.close();
    await rm(dataDir, { recursive: true, force: true });
  });
  const url = "/api/v1/themes";
  const [first] = (await app.inject(url)).json();
  const payload = { name: "<my theme>", description: "Описание", accent: [4, 5, 7], volumeDisplay: "both", playerHeight: 60, palette: first.palette };
  const publish = { method: "POST", url: "/auth/themes/publish", payload, headers: { origin } };
  assert.equal((await app.inject(publish)).statusCode, 401);
  publish.headers.cookie = "session=test";
  assert.equal((await app.inject({ ...publish, headers: { origin: "https://example.org" } })).statusCode, 403);
  assert.equal((await app.inject({ ...publish, payload: { ...payload, author: "fake" } })).statusCode, 400);
  assert.equal((await app.inject({ ...publish, payload: { ...payload, volumeDisplay: "wrong" } })).statusCode, 400);
  const image = "R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==";
  const bundle = { images: { knob: image }, design: { effects: { scene: "snow" } } };
  const path = { images: { knob: "C:/file.png" } };
  assert.equal((await app.inject({ ...publish, payload: { ...payload, bundle: path } })).statusCode, 400);
  payload.bundle = bundle;
  const responses = await Promise.all([app.inject(publish), app.inject(publish)]);
  assert.equal(responses[0].statusCode, 201);
  assert.equal(responses[0].json().id, responses[1].json().id);
  const { id, status } = responses[0].json();
  assert.equal(status, "pending");

  // Until the review only the author and the administrator know about the theme.
  const publicItems = async () => (await app.inject(url)).json().filter(item => item.authorKey);
  const as = (who, method, path, body) => app.inject({ method, url: path, payload: body, headers: { origin, cookie: "session=" + who } });
  assert.deepEqual(await publicItems(), []);
  assert.equal((await app.inject(url + "/" + id + "/bundle")).statusCode, 404);
  assert.equal((await as("test", "GET", "/auth/themes/mine")).json()[0].status, "pending");
  assert.deepEqual((await as("other", "GET", "/auth/themes/mine")).json(), []);
  assert.equal((await as("test", "GET", "/auth/admin/themes")).statusCode, 404);
  assert.equal((await as("test", "POST", "/auth/admin/themes/" + id, { status: "approved" })).statusCode, 404);
  assert.equal((await app.inject("/auth/admin/themes")).statusCode, 401);
  const queue = (await as("admin", "GET", "/auth/admin/themes")).json();
  assert.equal(queue.themes[0].id, id);
  assert.deepEqual(queue.counts, { pending: 1 });
  assert.deepEqual((await as("admin", "GET", "/auth/admin/themes/" + id + "/bundle")).json(), bundle);

  for (const path of ["/auth/admin/themes", "/auth/admin/themes/" + id + "/bundle", "/auth/themes/mine"]) {
    const head = await as("admin", "HEAD", path);
    assert.equal(head.statusCode, 200);
    assert.equal(head.body, "");
  }

  // A copy under another name is refused, whoever sends it.
  const copy = { ...payload, name: "Моя", description: "Скачал и переименовал", playerHeight: 90 };
  const early = await as("other", "POST", "/auth/themes/publish", copy);
  assert.equal(early.statusCode, 409);
  assert.equal(early.json().id, undefined, "a theme under review is not given away");
  const builtin = { ...copy, palette: first.palette, accent: first.accent, bundle: undefined };
  assert.equal((await as("other", "POST", "/auth/themes/publish", builtin)).json().id, first.id);

  // Refused themes can be sent again.
  assert.equal((await as("admin", "POST", "/auth/admin/themes/" + id, { status: "maybe" })).statusCode, 400);
  assert.equal((await as("admin", "POST", "/auth/admin/themes/" + id, { status: "rejected", note: "Не видно текст" })).statusCode, 204);
  assert.equal((await as("test", "GET", "/auth/themes/mine")).json()[0].note, "Не видно текст");
  assert.deepEqual((await app.inject(publish)).json(), { id, status: "pending" });
  assert.equal((await as("admin", "POST", "/auth/admin/themes/" + id, { status: "approved" })).statusCode, 204);
  assert.equal((await as("other", "POST", "/auth/themes/publish", copy)).json().id, id);
  assert.equal((await as("admin", "POST", "/auth/themes/publish", { ...copy, accent: [9, 9, 9] })).json().status, "approved");
  const extra = (await publicItems()).find(item => item.id !== id);
  assert.equal((await as("admin", "DELETE", "/auth/admin/themes/" + extra.id)).statusCode, 204);

  await app.close();
  app = start();
  assert.equal((await app.inject({ method: "HEAD", url: url + "/" + id + "/bundle" })).statusCode, 200);
  const items = (await app.inject(url)).json().filter(item => item.authorKey);
  assert.equal(items.length, 1);
  assert.equal(items[0].playerHeight, 60);
  assert.equal(items[0].volumeDisplay, "both");
  assert.equal(items[0].author, "Пользователь");
  assert.equal(items[0].name, payload.name);
  assert.equal(items[0].authorKey, items[0].id);
  assert.equal(items[0].owner, undefined);
  assert.equal(items[0].bundle, undefined);
  assert.equal(items[0].bundleHash.length, 64);
  assert.deepEqual((await app.inject(url + "/" + items[0].id + "/bundle")).json(), bundle);
  assert.equal((await app.inject(url + "/missing/bundle")).statusCode, 404);
});

test("themes published before the review stay public", async t => {
  const { mkdtemp, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { DatabaseSync } = await import("node:sqlite");
  const { openCatalog } = await import("./themes/server/storage.mjs");
  const dir = await mkdtemp(join(tmpdir(), "mashiro-old-"));
  const old = new DatabaseSync(join(dir, "themes.sqlite"));
  old.exec(`CREATE TABLE themes (id TEXT PRIMARY KEY, owner TEXT NOT NULL, author TEXT NOT NULL, content TEXT NOT NULL, UNIQUE(owner,content));
    CREATE TABLE theme_bundles (id TEXT PRIMARY KEY REFERENCES themes(id) ON DELETE CASCADE, data TEXT NOT NULL)`);
  const palette = { background: [1, 1, 1], surface: [2, 2, 2], raised: [3, 3, 3], hover: [4, 4, 4], text: [255, 255, 255] };
  old.prepare("INSERT INTO themes VALUES('old','7','Кто-то',?)").run(JSON.stringify({ name: "Старая", description: "Есть", palette }));
  old.close();
  const catalog = openCatalog(dir);
  t.after(async () => {
    catalog.close();
    await rm(dir, { recursive: true, force: true });
  });
  assert.equal(catalog.all().at(-1).name, "Старая");
  const copy = { name: "Новая", description: "Копия", palette };
  assert.deepEqual(catalog.publish({ id: 8, name: "Другой" }, copy).twin, { id: "old", name: "Старая" });
  assert.equal(catalog.publish({ id: 7, name: "Кто-то" }, copy).status, "pending", "the author may send a new version");
});
