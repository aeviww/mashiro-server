import { analytics } from "../analytics/server.mjs";
import { share } from "../share/src/app.mjs";
import { catalogRoutes } from "./catalog/routes.mjs";
import Fastify from "fastify";
const app = Fastify({ logger: { serializers: { req: req => ({ method: req.method, route: req.routeOptions?.url }) } }, requestTimeout: 120000 });
app.register(share);
app.register(analytics, { token: process.env.POSTHOG_KEY });

app.register(catalogRoutes);

await app.listen({ host: "127.0.0.1", port: Number(process.env.API_PORT || 3001) });
