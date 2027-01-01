import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { scheduleCleanup } from "./cleanup.mjs";
import { loadConfig } from "./config.mjs";
import { sendHtml } from "./http.mjs";
import { renderErrorPage } from "./pages/error.mjs";
import { apiRoutes } from "./routes/api.mjs";
import { publicRoutes } from "./routes/public.mjs";
import { createStorage } from "./storage.mjs";

export async function share(app, { config = loadConfig() }) {
  const storage = createStorage(config);
  await storage.init();
  const cleanup = scheduleCleanup({ config, storage, log: message => app.log.info(message) });
  app.addHook("onClose", async () => cleanup?.stop());

  app.addHook("onRequest", async (request, reply) => {
    reply.header("Referrer-Policy", "no-referrer");
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("Cache-Control", "no-store");
  });

  app.setErrorHandler((error, request, reply) => {
    const status = error.statusCode || 500;
    if (status >= 500) request.log.error(error);
    reply.code(status);
    if (request.url.startsWith("/api/")) {
      return reply.send({ error: status >= 500 ? "internal error" : error.message });
    }
    const message = status >= 500 ? "Что-то пошло не так. Попробуй позже." : error.message;
    return sendHtml(reply, () => renderErrorPage(status, message));
  });

  app.get("/health", async () => ({ ok: true }));
  app.get("/ready/share", { exposeHeadRoute: false }, async (req, reply) => {
    if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.ip)) return reply.code(404).send();
    const dir = await mkdtemp(join(config.dataDir, "tracks", ".check-"));
    try {
      const file = join(dir, "probe");
      await writeFile(file, "ok");
      if (await readFile(file, "utf8") !== "ok") return reply.code(503).send();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
    return reply.code(204).send();
  });
  app.register(apiRoutes, { config, storage });
  app.register(publicRoutes, { config, storage });
}
