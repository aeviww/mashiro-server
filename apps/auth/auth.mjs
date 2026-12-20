import Fastify from "fastify";
import cookie from "@fastify/cookie";
import { configuredProviders } from "./oauth/providers.mjs";
import { loginRoutes } from "./routes/login.mjs";
import { sessionRoutes } from "./routes/session.mjs";

export function createAuth({ db, env = process.env, send = fetch }) {
  const app = Fastify();
  const localOrigin = `http://127.0.0.1:${env.NUXT_PORT || 3000}`;
  const origin = new URL(env.WEB_ORIGIN || localOrigin).origin;
  const providers = configuredProviders(env, origin);
  const cookies = {
    path: "/auth",
    httpOnly: true,
    sameSite: "lax",
    secure: origin.startsWith("https:"),
  };

  app.register(cookie);
  app.addHook("onRequest", async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    reply.header("Referrer-Policy", "no-referrer");
  });

  const options = { db, origin, providers, cookies };
  app.register(loginRoutes, { ...options, send });
  app.register(sessionRoutes, options);
  return app;
}
