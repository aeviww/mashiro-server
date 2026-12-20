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

  const headers = { authorization: "Bearer test" };
  const url = "/api/tracks";
  const request = { method: "POST", url, payload: { title: "Тест" } };
  assert.equal((await app.inject(request)).statusCode, 401);
  const created = await app.inject({ ...request, headers });
  assert.equal(created.statusCode, 201);
  const { id } = created.json();
  const page = "/t/" + id;

  for (const [file, type] of [["audio", "audio/mpeg"], ["cover", "image/png"]]) {
    const response = await app.inject({
      method: "PUT",
      url: url + "/" + id + "/" + file,
      headers: { ...headers, "content-type": type },
      payload: Buffer.from("012345"),
    });
    assert.equal(response.statusCode, 200, response.body);
  }

  assert.match((await app.inject(page)).body, /Тест/);
  assert.equal((await app.inject(page + "/cover")).body, "012345");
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
  const removed = await app.inject({ method: "DELETE", url: url + "/" + id, headers });
  assert.equal(removed.statusCode, 200);
  assert.equal((await app.inject(page)).statusCode, 404);
});
