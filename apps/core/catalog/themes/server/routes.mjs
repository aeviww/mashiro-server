import { loadConfig } from "../../../../share/src/config.mjs";
import { openCatalog } from "./storage.mjs";
import { submission } from "./schema.mjs";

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
  app.addHook("onClose", async () => catalog.close());
  app.get("/api/v1/themes", (_, reply) => reply.header("Cache-Control", "no-cache").send(catalog.all()));
  app.post("/auth/themes/publish", { bodyLimit: 4096 }, async (request, reply) => {
    if (request.headers.origin !== new URL(config.publicBase).origin) return reply.code(403).send();
    const data = submission.safeParse(request.body);
    if (!data.success) return reply.code(400).send();
    reply.header("Cache-Control", "no-store");
    let user;
    try {
      user = await getUser(request.headers.cookie);
    } catch {
      return reply.code(503).send({ error: "Auth unavailable" });
    }
    if (!user) return reply.code(401).send();
    const result = catalog.publish(user, data.data);
    if (!result) return reply.code(429).send();
    return reply.code(201).send(result);
  });
}
