import { themeRoutes } from "./themes/server/routes.mjs";
export { themeCatalog } from "./themes/server/schema.mjs";
import { readFile } from "node:fs/promises";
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

export async function catalogRoutes(app, options) {
  await app.register(cors, {
    origin: [
      /^http:\/\/(localhost|127\.0\.0\.1):\d+$/,
      "tauri://localhost", "http://tauri.localhost", "https://tauri.localhost",
    ],
    methods: ["GET"],
  });

  app.register(themeRoutes, options);

  app.get("/api/health", async () => ({ status: "ok" }));
  app.get("/api/v1/addons", async (request, reply) => {
    try {
      const json = await readFile(new URL("../addons.json", import.meta.url), "utf8");
      return catalog.parse(JSON.parse(json));
    } catch (error) {
      request.log.error(error);
      return reply.code(500).send({ error: "Catalog unavailable" });
    }
  });
}
