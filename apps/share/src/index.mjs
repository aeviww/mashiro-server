import Fastify from "fastify";
import { share } from "./app.mjs";
import { loadConfig } from "./config.mjs";

const config = loadConfig();
const app = Fastify({ logger: true });
app.register(share, { config });
await app.listen({ host: config.host, port: config.port });
