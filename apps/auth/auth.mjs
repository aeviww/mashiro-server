import { clientIp, createCountLimiter } from "../share/src/rateLimit.mjs";
import { accountRoutes } from "./routes/accounts.mjs";
import { desktopRoutes } from "./routes/desktop.mjs";
import { appRoutes } from "./routes/app.mjs";
import { appAuthorization } from "./routes/authorized.mjs";
import { inviteRoutes } from "./routes/invites.mjs";
import { socialRoutes } from "./routes/social.mjs";
import { expire } from "./db/social.mjs";
import { passes } from "./pass.mjs";
import { passkeyRoutes } from "./routes/passkeys.mjs";
import Fastify from "fastify";
import cookie from "@fastify/cookie";
import { configuredProviders } from "./oauth/providers.mjs";
import { loginRoutes } from "./routes/login.mjs";
import { sessionRoutes } from "./routes/session.mjs";

export function createAuth({ db, env = process.env, send = fetch }) {
  const app = Fastify({ bodyLimit: 65536 });
  const localOrigin = `http://127.0.0.1:${env.NUXT_PORT || 3000}`;
  const origin = new URL(env.WEB_ORIGIN || localOrigin).origin;
  if (!origin.startsWith("https:") && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) {
    throw new Error("WEB_ORIGIN requires HTTPS outside localhost");
  }
  const issuance = createCountLimiter({ max: 60, windowMs: 60000 });
  const pass = passes(env.TOGETHER_SEED);
  const providers = configuredProviders(env, origin);
  const cookies = {
    path: "/auth",
    httpOnly: true,
    sameSite: "lax",
    secure: origin.startsWith("https:"),
  };

  app.setErrorHandler((error, req, reply) => {
    const status = error.statusCode || 500;
    if (status >= 500) req.log.error({ requestId: req.id, code: error.code }, "Auth failed");
    return reply.code(status).send({ error: status >= 500 ? "Auth unavailable" : "Bad request" });
  });
  // Internal only. The web proxy exposes /auth/**, never /ready.
  app.get("/ready", { exposeHeadRoute: false }, async (_, reply) => {
    await db.query("SELECT 1 FROM mashiro_auth.sessions LIMIT 0");
    return reply.code(204).send();
  });
  app.register(cookie);
  app.addHook("onRequest", async (req, reply) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("X-Frame-Options", "DENY");
    reply.header("Cache-Control", "no-store");
    reply.header("Referrer-Policy", "no-referrer");
    if (["POST", "DELETE"].includes(req.method)) {
      const native = /^\/auth\/(desktop\/approve|app(\/.*)?)$/.test(req.routeOptions.url);
      if (native ? req.headers.origin !== undefined : req.headers.origin !== origin) {
        return reply.code(403).send();
      }
    }
    if (/\/(login|link|options|start|connect)$/.test(req.routeOptions.url)) {
      const result = issuance.take(clientIp(req, { trustProxy: env.TRUST_PROXY === "1" }));
      if (!result.ok) return reply.header("Retry-After", result.retryAfter).code(429).send();
    }
  });

  let minutes = 0;
  const cleanup = setInterval(async () => {
    try {
      for (const table of ["attempts", "sessions", "challenges", "room_invites"]) {
        await db.query(`DELETE FROM mashiro_auth.${table} WHERE expires_at <= now()`);
      }
      if (minutes++ % 60 === 0) await expire(db);
    } catch (error) {
      app.log.error(error);
    }
  }, 60000);
  cleanup.unref();
  app.addHook("onClose", async () => clearInterval(cleanup));

  const options = { db, origin, providers, cookies };
  app.register(loginRoutes, { ...options, send });
  app.register(sessionRoutes, options);
  app.register(accountRoutes, options);
  app.register(passkeyRoutes, options);
  app.register(desktopRoutes, { ...options, send });
  const authorized = appAuthorization(db);
  app.register(appRoutes, { db, send, pass, authorized });
  app.register(inviteRoutes, { db, authorized });
  // The relay operator copies this into MASHIRO_SITE_KEY.
  app.get("/auth/together-key", async (_, reply) => pass ? { key: pass.publicKey } : reply.code(404).send());
  app.register(socialRoutes, options);
  return app;
}
