// Preloaded in each node:test process. Only record method, registered pattern and status.
import { subscribe } from "node:diagnostics_channel";
import { appendFileSync } from "node:fs";

const file = process.env.MASHIRO_ROUTE_CHECK;
if (file) {
  const record = (method, url, status = 0) => {
    if (url) appendFileSync(file, JSON.stringify([method, url, status]) + "\n");
  };
  subscribe("fastify.initialization", ({ fastify }) => {
    fastify.addHook("onRoute", route => {
      for (const method of [route.method].flat()) record(method, route.url);
    });
    fastify.addHook("onResponse", async (req, res) => {
      record(req.method, req.routeOptions.url, res.statusCode);
    });
  });
}
