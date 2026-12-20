import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { join } from "node:path";

import { HttpError, parseRange, requestBaseUrl, sendHtml } from "../http.mjs";
import { audioInfo, downloadName } from "../media.mjs";
import { renderLandingPage } from "../pages/landing.mjs";
import { renderTrackPage } from "../pages/track.mjs";

export async function publicRoutes(app, { config, storage }) {
  app.addHook("onRequest", async (req) => {
    if (req.params.id && !config.idPattern.test(req.params.id)) {
      throw new HttpError(404, "Такой ссылки нет.");
    }
  });

  app.get("/", async (req, reply) => sendHtml(reply, renderLandingPage()));
  for (const file of ["icon.png", "favicon.png"]) {
    app.get("/" + file, async (req, reply) => {
      reply.header("Cache-Control", "public, max-age=86400");
      return reply.type("image/png").send(createReadStream(join(config.publicDir, file)));
    });
  }

  app.get("/t/:id", async (req, reply) => {
    const meta = await storage.readMeta(req.params.id);
    if (!meta?.audio) throw new HttpError(404, "Такой ссылки нет.");
    return sendHtml(reply, renderTrackPage(meta, requestBaseUrl(req, config)));
  });

  app.get("/t/:id/cover", async (req, reply) => {
    const meta = await storage.readMeta(req.params.id);
    if (!meta?.cover) throw new HttpError(404, "Такой ссылки нет.");
    reply.header("Cache-Control", "public, max-age=31536000, immutable");
    reply.header("Content-Security-Policy", "default-src 'none'; sandbox");
    return reply.type(meta.coverType || "image/jpeg").send(createReadStream(storage.coverPath(req.params.id)));
  });

  app.get("/t/:id/audio", (req, reply) => serveAudio(req, reply, false));
  app.get("/t/:id/download", (req, reply) => serveAudio(req, reply, true));

  async function serveAudio(req, reply, attachment) {
    const { id } = req.params;
    const meta = await storage.readMeta(id);
    if (!meta) throw new HttpError(404, "Такой ссылки нет.");

    const path = storage.audioPath(id);
    let info;
    try {
      info = await stat(path);
    } catch {
      throw new HttpError(404, "Такой ссылки нет.");
    }

    const audio = audioInfo(meta.codec);
    const name = downloadName(meta);
    const encoded = encodeURIComponent(name);
    const headers = {
      "Content-Type": audio.mime,
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `${attachment ? "attachment" : "inline"}; filename="${name.replace(/[^\x20-\x7E]/g, "_")}"; filename*=UTF-8''${encoded}`,
    };

    const range = parseRange(req.headers.range, info.size);
    if (range?.invalid) {
      return reply.code(416).header("Content-Range", `bytes */${info.size}`).send();
    }

    reply.headers(headers);
    if (range) {
      reply.code(206).header("Content-Range", `bytes ${range.start}-${range.end}/${info.size}`);
      reply.header("Content-Length", range.end - range.start + 1);
    } else {
      reply.header("Content-Length", info.size);
    }
    return reply.send(createReadStream(path, range ?? undefined));
  }
}
