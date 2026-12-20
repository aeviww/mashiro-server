import { analytics } from "../analytics/server.mjs";
import { share } from "../share/src/app.mjs";
import { readFile } from "node:fs/promises";
import Fastify from "fastify";
import cors from "@fastify/cors";
import { z } from "zod";

const metadata = {
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  description: z.string().min(1),
};
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const catalog = z.array(z.discriminatedUnion("type", [
  z.strictObject({
    ...metadata,
    type: z.literal("theme"),
    values: z.strictObject({
      customBackground: color,
      customSurface: color,
      customText: color,
      accent: color,
    }),
  }),
  z.strictObject({
    ...metadata,
    type: z.literal("preset"),
    values: z.strictObject({
      density: z.enum(["compact", "comfortable", "spacious"]),
      cardSize: z.int().min(112).max(224),
      radius: z.int().min(0).max(26),
    }),
  }),
]));

const app = Fastify({ logger: true, requestTimeout: 120000 });
app.register(share);
app.register(analytics, { token: process.env.POSTHOG_KEY });

app.register(async function catalogRoutes(app) {
  await app.register(cors, {
    origin: [
      /^http:\/\/(localhost|127\.0\.0\.1):\d+$/,
      "tauri://localhost", "http://tauri.localhost", "https://tauri.localhost",
    ],
    methods: ["GET"],
  });

  app.get("/api/health", async () => ({ status: "ok" }));
  app.get("/api/v1/addons", async (request, reply) => {
    try {
      const json = await readFile(new URL("./addons.json", import.meta.url), "utf8");
      return catalog.parse(JSON.parse(json));
    } catch (error) {
      request.log.error(error);
      return reply.code(500).send({ error: "Catalog unavailable" });
    }
  });
});

await app.listen({ host: "127.0.0.1", port: Number(process.env.API_PORT || 3001) });
