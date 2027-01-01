import { loadConfig } from "../../../../share/src/config.mjs";
import { openCatalog } from "./storage.mjs";
import { decision, statuses, submission } from "./schema.mjs";

async function session(cookie) {
  const token = cookie?.match(/(?:^|;\s*)session=([\w-]{43})(?:;|$)/)?.[1];
  if (!token) return null;
  const response = await fetch(`http://127.0.0.1:${process.env.AUTH_PORT || 3002}/auth/session`, {
    headers: { cookie: "session=" + token }, redirect: "error", signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) throw new Error("Session unavailable");
  return (await response.json()).user;
}

export async function themeRoutes(app, { config = loadConfig(), getUser = session }) {
  const catalog = openCatalog(config.dataDir);
  const { origin } = new URL(config.publicBase);
  app.addHook("onClose", async () => catalog.close());
  app.get("/api/v1/themes", (_, reply) => reply.header("Cache-Control", "no-cache").send(catalog.all()));
  app.get("/api/v1/themes/:id/bundle", (request, reply) => {
    const data = catalog.bundle(request.params.id);
    if (!data) return reply.code(404).send();
    return reply.type("application/json").send(data);
  });

  function signedIn(action, { admin = false } = {}) {
    return async (request, reply) => {
      reply.header("Cache-Control", "no-store");
      if (request.method !== "GET" && request.headers.origin !== origin) return reply.code(403).send();
      let user;
      try {
        user = await getUser(request.headers.cookie);
      } catch {
        return reply.code(503).send({ error: "Auth unavailable" });
      }
      if (!user) return reply.code(401).send();
      // The page does not exist for everybody else.
      if (admin && user.admin !== true) return reply.code(404).send();
      return action(request, reply, user);
    };
  }

  app.post("/auth/themes/publish", { bodyLimit: 12 * 1024 * 1024 }, signedIn((request, reply, user) => {
    const data = submission.safeParse(request.body);
    if (!data.success) return reply.code(400).send();
    const result = catalog.publish(user, data.data);
    if (!result) return reply.code(429).send();
    if (result.twin) return reply.code(409).send({ error: "duplicate", ...result.twin });
    return reply.code(201).send(result);
  }));
  app.get("/auth/themes/mine", signedIn((_, reply, user) => reply.send(catalog.mine(user))));

  const admin = { admin: true };
  app.get("/auth/admin/themes", signedIn((request, reply) => {
    const { status = "pending" } = request.query;
    if (!statuses.includes(status)) return reply.code(400).send();
    return reply.send(catalog.review(status));
  }, admin));
  app.get("/auth/admin/themes/:id/bundle", signedIn((request, reply) => {
    const data = catalog.anyBundle(request.params.id);
    return data ? reply.type("application/json").send(data) : reply.code(404).send();
  }, admin));
  app.post("/auth/admin/themes/:id", signedIn((request, reply) => {
    const data = decision.safeParse(request.body);
    if (!data.success) return reply.code(400).send();
    return reply.code(catalog.decide(request.params.id, data.data.status, data.data.note) ? 204 : 404).send();
  }, admin));
  app.delete("/auth/admin/themes/:id", signedIn((request, reply) =>
    reply.code(catalog.remove(request.params.id) ? 204 : 404).send(), admin));
}
