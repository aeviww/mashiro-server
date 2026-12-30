import sharp from "sharp";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import Fastify from "fastify";
import { share } from "./app.mjs";
import { loadConfig } from "./config.mjs";

test("publish, stream, download and delete a track", async (t) => {
  const dataDir = await mkdtemp(join(tmpdir(), "mashiro-share-"));
  const app = Fastify();
  t.after(async () => {
    await app.close();
    await rm(dataDir, { recursive: true, force: true });
  });
  const config = loadConfig({ DATA_DIR: dataDir, SHARE_TOKEN: "test", RETENTION_DAYS: "0" });
  app.register(share, { config });

  for (const path of ["/", "/health", "/share/download", "/share/latin.woff2", "/icon.png", "/favicon.png"]) {
    assert.equal((await app.inject(path)).statusCode, 200, path);
  }
  assert.equal((await app.inject("/ready/share")).statusCode, 204);
  assert.equal((await app.inject({ url: "/ready/share", remoteAddress: "192.0.2.1" })).statusCode, 404);
  const landing = await app.inject("/share");
  assert.equal(landing.statusCode, 200);
  assert.match(landing.body, /Поделиться MP3/);
  assert.match(landing.body, /Последний трамвай/);
  assert.ok(landing.body.includes('href="mailto:hey@aevi.lol"'));
  assert.equal((await app.inject("/share/")).statusCode, 200);
  const preview = await app.inject({ url: "/share/audio", headers: { range: "bytes=0-2" } });
  assert.equal(preview.statusCode, 206);
  assert.equal(preview.headers["content-type"], "audio/mpeg");
  assert.equal((await app.inject("/share/cover")).headers["content-type"], "image/jpeg");
  const demo = await app.inject("/share/preview.jpg");
  const { width, height, format } = await sharp(demo.rawPayload).metadata();
  assert.deepEqual([width, height, format], [1200, 630, "jpeg"]);
  const font = await app.inject("/share/cyrillic.woff2");
  assert.equal(font.headers["content-type"], "font/woff2");

  const headers = { authorization: "Bearer test" };
  const url = "/api/tracks";
  const request = { method: "POST", url, payload: { title: "Тест", artist: "A & B" } };
  assert.equal((await app.inject(request)).statusCode, 401);
  const created = await app.inject({ ...request, headers });
  assert.equal(created.statusCode, 201);
  const { id, writeToken } = created.json();
  assert.match(writeToken, /^[\w-]{43}$/);
  assert.equal(created.headers["cache-control"], "no-store");
  const other = (await app.inject({ ...request, headers })).json();
  for (const auth of [headers, { ...headers, "x-track-token": other.writeToken }]) {
    for (const suffix of ["", "/audio", "/cover"]) {
      const result = await app.inject({ method: suffix ? "PUT" : "DELETE", url: url + "/" + id + suffix, headers: auth });
      assert.equal(result.statusCode, 403);
    }
  }
  headers["x-track-token"] = writeToken;
  const bad = await app.inject({ method: "PUT", url: url + "/" + id + "/cover",
    headers: { ...headers, "content-type": "image/png" }, payload: Buffer.from("<svg />") });
  assert.equal(bad.statusCode, 415);
  const png = await sharp({ create: { width: 20, height: 20, channels: 3, background: "red" } }).png().toBuffer();
  const page = "/share/t/" + id;

  assert.equal(created.json().url, "https://themashiro.cv" + page);

  const card = page + "/preview.jpg";
  assert.equal((await app.inject(card)).statusCode, 404);
  let fallback;
  for (const [file, type] of [["audio", "audio/mpeg"], ["cover", "image/png"]]) {
    const response = await app.inject({
      method: "PUT",
      url: url + "/" + id + "/" + file,
      headers: { ...headers, "content-type": type },
      payload: file === "audio" ? Buffer.from("012345") : png,
    });
    assert.equal(response.statusCode, 200, response.body);
    const image = await app.inject(card);
    assert.equal(image.headers["content-type"], "image/jpeg");
    if (file === "audio") fallback = image.rawPayload;
    else assert.notDeepEqual(image.rawPayload, fallback);

  }

  assert.equal((await app.inject("/t/" + id)).statusCode, 200);
  assert.equal((await app.inject("/t/" + id + "/audio")).body, "012345");
  const track = await app.inject(page);
  assert.equal(track.statusCode, 200);
  assert.match(track.body, /Тест/);
  assert.ok(track.body.includes(`property="og:url" content="https://themashiro.cv${page}"`));
  assert.ok(track.body.includes(`src="${page}/audio"`));
  assert.deepEqual((await app.inject(page + "/cover")).rawPayload, png);
  assert.ok(!track.body.includes(writeToken) && !track.body.includes("writeHash"));
  const nonce = track.body.match(/<script nonce="([^"]+)">/)[1];
  assert.ok(track.headers["content-security-policy"].includes("script-src 'nonce-" + nonce + "'"));
  assert.ok(track.body.includes('property="og:description" content="A &amp; B"'));
  for (const key of ["og:image", "twitter:image"]) {
    assert.ok(track.body.includes(`"${key}" content="https://themashiro.cv${card}"`));
  }
  const cover = await app.inject("/share/cover");
  await app.inject({
    method: "PUT", url: url + "/" + id + "/cover",
    headers: { ...headers, "content-type": "image/jpeg" }, payload: cover.rawPayload,
  });
  assert.deepEqual((await app.inject(card)).rawPayload, demo.rawPayload);
  assert.deepEqual((await app.inject("/t/" + id + "/preview.jpg")).rawPayload, demo.rawPayload);
  for (const path of ["/t/" + id + "/cover", "/t/" + id + "/download"]) {
    assert.equal((await app.inject(path)).statusCode, 200, path);
  }
  const audio = page + "/audio";
  const part = await app.inject({ url: audio, headers: { range: "bytes=1-3" } });
  assert.equal(part.statusCode, 206);
  assert.equal(part.body, "123");
  assert.equal(part.headers["content-range"], "bytes 1-3/6");
  const head = await app.inject({ method: "HEAD", url: audio });
  assert.equal(head.headers["content-length"], "6");
  assert.equal(head.body, "");
  const download = await app.inject(page + "/download");
  assert.match(download.headers["content-disposition"], /^attachment/);
  const staticPaths = ["/", "/health", "/share", "/share/", "/icon.png", "/favicon.png",
    "/share/audio", "/share/cover", "/share/download", "/share/preview.jpg", "/share/latin.woff2", "/share/cyrillic.woff2"];
  const publishedPaths = [page, "/t/" + id].flatMap(base =>
    ["", "/audio", "/cover", "/download", "/preview.jpg"].map(suffix => base + suffix));
  for (const path of [...staticPaths, ...publishedPaths]) {
    const head = await app.inject({ method: "HEAD", url: path });
    assert.equal(head.statusCode, 200, path);
    assert.equal(head.body, "", path);
    if (publishedPaths.includes(path)) assert.match(head.headers["cache-control"], /must-revalidate|no-store/);
  }
  const removed = await app.inject({ method: "DELETE", url: url + "/" + id, headers });
  assert.equal(removed.statusCode, 200);
  assert.equal((await app.inject(page)).statusCode, 404);
  assert.equal((await app.inject(card)).statusCode, 404);
});

test("links only target Yandex Music and forwarded IPs require a trusted local peer", async () => {
  const { sourceLink } = await import("./media.mjs");
  const { clientIp } = await import("./rateLimit.mjs");
  const url = "https://music.yandex.ru/track/1";
  assert.equal(sourceLink(url), url);
  for (const value of ["https://music.yandex.ru.example.org/", "http://music.yandex.ru/", "https://x@music.yandex.ru/"]) {
    assert.equal(sourceLink(value), "");
  }
  const req = { socket: { remoteAddress: "192.0.2.1" }, headers: { "x-forwarded-for": "192.0.2.2, 192.0.2.3" } };
  assert.equal(clientIp(req, { trustProxy: true }), "192.0.2.1");
  req.socket.remoteAddress = "127.0.0.1";
  assert.equal(clientIp(req, { trustProxy: true }), "192.0.2.3");
  assert.equal(clientIp(req, { trustProxy: false }), "127.0.0.1");
});
