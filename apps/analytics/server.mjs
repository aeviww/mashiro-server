import Fastify from "fastify";
import { isIP } from "node:net";
import { pathToFileURL } from "node:url";

const events = new Set(["app_opened", "playback_started", "wave_started", "lyrics_opened"]);
const origins = new Set(["tauri://localhost", "http://tauri.localhost", "https://tauri.localhost", "http://localhost:9000", "http://127.0.0.1:9000"]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const version = /^\d{1,4}\.\d{1,4}\.\d{1,4}(?:[-+][a-zA-Z0-9.-]{1,20})?$/;

function valid(data) {
  return data && Object.keys(data).length === 3 && events.has(data.event) &&
    typeof data.session === "string" && uuid.test(data.session) &&
    typeof data.version === "string" && version.test(data.version);
}

export async function analytics(app, { token, send = fetch, now = Date.now }) {
  if (token && !/^phc_[a-zA-Z0-9_-]+$/.test(token)) throw new Error("Invalid POSTHOG_KEY");

  const hits = new Map();
  const seen = new Set();
  let expires = now() + 60000;
  let total = 0;
  let pending = 0;

  app.addHook("onRequest", async (req, reply) => {
    reply.header("Cache-Control", "no-store").header("Vary", "Origin");
    const origin = req.headers.origin;
    if (origin && !origins.has(origin)) return reply.code(403).send();
    if (origin) reply.header("Access-Control-Allow-Origin", origin);
  });

  app.options("/events", async (req, reply) => {
    reply.header("Access-Control-Allow-Methods", "POST");
    reply.header("Access-Control-Allow-Headers", "Content-Type");
    reply.header("Access-Control-Max-Age", "600");
    return reply.code(204).send();
  });

  async function checkRequest(req, reply) {
    if (!token) return reply.code(503).send();
    if (req.headers["content-type"]?.split(";")[0].trim() !== "application/json") {
      return reply.code(415).send();
    }
    const ip = req.headers["x-real-ip"];
    if (!isIP(ip ?? "")) return reply.code(403).send();

    if (now() >= expires) {
      hits.clear();
      seen.clear();
      total = 0;
      expires = now() + 60000;
    }
    const count = hits.get(ip) ?? 0;
    if (count >= 30 || total >= 600 || pending >= 24) return reply.code(429).send();
    hits.set(ip, count + 1);
    total++;
  }

  app.post("/events", { bodyLimit: 512, onRequest: checkRequest }, async (req, reply) => {
    const data = req.body;
    if (!valid(data)) return reply.code(400).send();
    const key = data.session + ":" + data.event;
    if (seen.has(key)) return reply.code(204).send();
    if (pending >= 24) return reply.code(429).send();

    seen.add(key);
    pending++;
    try {
      const response = await send("https://us.i.posthog.com/i/v0/e/", {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(5000),
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          api_key: token,
          distinct_id: data.session,
          event: data.event,
          properties: {
            app_version: data.version,
            $process_person_profile: false,
            $geoip_disable: true,
          },
        }),
      });
      await response.body?.cancel();
      if (!response.ok) throw new Error("PostHog rejected event");
      return reply.code(204).send();
    } catch {
      seen.delete(key);
      return reply.code(502).send();
    } finally {
      pending--;
    }
  });

  app.route({
    method: ["GET", "PUT", "DELETE", "PATCH"],
    url: "/events",
    handler: async (req, reply) => reply.code(405).send(),
  });
}

export function createAnalytics(options) {
  const app = Fastify({ requestTimeout: 10000 });
  app.server.maxConnections = 128;
  app.get("/health", async (req, reply) => reply.code(204).send());
  app.register(analytics, options);
  return app;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const app = createAnalytics({ token: process.env.POSTHOG_KEY });
  await app.listen({ port: 8788, host: "0.0.0.0" });
}
