import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createAnalytics } from "./server.mjs";

const event = { event: "app_opened", session: randomUUID(), version: "0.2.0" };

async function setup(t) {
  const sent = [];
  let time = 0;
  const server = createAnalytics({
    token: "phc_test",
    now: () => time,
    send: async (url, init) => {
      sent.push({ url, body: JSON.parse(init.body) });
      return new Response(null, { status: 204 });
    },
  });
  const address = await server.listen({ port: 0, host: "127.0.0.1" });
  t.after(() => server.close());
  const url = address + "/events";
  async function post(data, headers = {}) {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-real-ip": "192.0.2.1",
        ...headers,
      },
      body: JSON.stringify(data),
    });
    return response.status;
  }
  return {
    sent,
    post,
    advance: () => {
      time += 60000;
    },
  };
}

test("forwards only approved fields once per session and event in a window", async (t) => {
  const { sent, post } = await setup(t);
  assert.equal(await post(event), 204);
  assert.equal(await post(event), 204);
  assert.deepEqual(sent, [
    {
      url: "https://us.i.posthog.com/i/v0/e/",
      body: {
        api_key: "phc_test",
        distinct_id: event.session,
        event: event.event,
        properties: {
          app_version: event.version,
          $process_person_profile: false,
          $geoip_disable: true,
        },
      },
    },
  ]);
});

test("rejects unknown origins, arbitrary fields, invalid values and oversized requests", async (t) => {
  const { sent, post } = await setup(t);
  assert.equal(await post(event, { origin: "https://example.com" }), 403);
  for (const extra of [
    { title: "private" },
    { session: "bad" },
    { version: "bad" },
    { event: "unknown" },
  ])
    assert.equal(await post({ ...event, ...extra }), 400);
  assert.equal(await post("x".repeat(513)), 413);
  assert.equal(sent.length, 0);
});

test("limits individual addresses and resets the bucket after a minute", async (t) => {
  const { post, advance } = await setup(t);
  for (let i = 0; i < 30; i++) assert.equal(await post(event), 204);
  assert.equal(await post(event), 429);
  assert.equal(await post(event, { "x-real-ip": "192.0.2.2" }), 204);
  advance();
  assert.equal(await post(event), 204);
});

test("health, preflight and unsupported methods never send events", async t => {
  const app = createAnalytics({ token: "phc_test", send: async () => assert.fail("unexpected event") });
  t.after(() => app.close());
  for (const method of ["GET", "HEAD"]) {
    assert.equal((await app.inject({ method, url: "/health" })).statusCode, 204);
  }
  for (const method of ["GET", "HEAD", "DELETE", "PATCH", "PUT"]) {
    const response = await app.inject({ method, url: "/events" });
    assert.equal(response.statusCode, 405);
  }
  const headers = { origin: "http://127.0.0.1:9000", "access-control-request-method": "POST" };
  const response = await app.inject({ method: "OPTIONS", url: "/events", headers });
  assert.equal(response.statusCode, 204);
  assert.equal(response.headers["access-control-allow-methods"], "POST");
});
