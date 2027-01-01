import { previewRenderer } from "../preview.mjs";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

import { HttpError, parseRange, sendHtml } from "../http.mjs";
import { audioInfo, downloadName } from "../media.mjs";
import { renderTrackPage } from "../pages/track.mjs";

export async function publicRoutes(app, { config, storage }) {
  app.addHook("onRequest", async (req) => {
    if (req.params.id && !config.idPattern.test(req.params.id)) {
      throw new HttpError(404, "Такой ссылки нет.");
    }
  });

  // A published item can be deleted or expire before a cached response does.
  const revalidate = "public, max-age=0, must-revalidate";
  const preview = previewRenderer(join(config.publicDir, "icon.png"));
  async function sendPreview(req, reply) {
    const { id } = req.params;
    let cover = join(config.publicDir, "last-tram.jpg");
    if (id) {
      const meta = await storage.readMeta(id);
      if (!meta?.audio) throw new HttpError(404, "Такой ссылки нет.");
      cover = meta.cover ? storage.coverPath(id) : null;
    }
    const jpeg = await preview(cover);
    reply.header("Cache-Control", id ? revalidate : "public, max-age=300");
    return reply.type("image/jpeg").send(jpeg);
  }
  app.get("/share/preview.jpg", sendPreview);

  const demoAudio = join(config.publicDir, "last-tram.mp3");
  const demo = {
    title: "Последний трамвай",
    artist: "mashiro",
    codec: "mp3",
    duration: 55,
    cover: true,
    bytes: (await stat(demoAudio)).size,
  };
  const landing = async (req, reply) => sendHtml(reply, nonce => renderTrackPage(demo, config.publicBase, nonce));
  app.get("/", landing);
  app.get("/share", landing);
  app.get("/share/", landing);
  app.get("/share/cover", async (req, reply) =>
    reply.type("image/jpeg").send(createReadStream(join(config.publicDir, "last-tram.jpg"))));
  app.get("/share/audio", (req, reply) => serveAudio(req, reply, false));
  app.get("/share/download", (req, reply) => serveAudio(req, reply, true));

  for (const subset of ["latin", "cyrillic"]) {
    const font = fileURLToPath(import.meta.resolve(
      `@fontsource-variable/manrope/files/manrope-${subset}-wght-normal.woff2`,
    ));
    app.get(`/share/${subset}.woff2`, async (req, reply) => {
      reply.header("Cache-Control", "public, max-age=86400");
      return reply.type("font/woff2").send(createReadStream(font));
    });
  }
  for (const file of ["icon.png", "favicon.png"]) {
    app.get("/" + file, async (req, reply) => {
      reply.header("Cache-Control", "public, max-age=86400");
      return reply.type("image/png").send(createReadStream(join(config.publicDir, file)));
    });
  }

  for (const prefix of ["/share/t", "/t"]) {
    app.get(`${prefix}/:id/preview.jpg`, sendPreview);
    app.get(`${prefix}/:id`, async (req, reply) => {
      const meta = await storage.readMeta(req.params.id);
      if (!meta?.audio) throw new HttpError(404, "Такой ссылки нет.");
      return sendHtml(reply, nonce => renderTrackPage(meta, config.publicBase, nonce));
    });

    app.get(`${prefix}/:id/cover`, async (req, reply) => {
      const meta = await storage.readMeta(req.params.id);
      if (!meta?.cover) throw new HttpError(404, "Такой ссылки нет.");
      reply.header("Cache-Control", revalidate);
      reply.header("Content-Security-Policy", "default-src 'none'; sandbox");
      if (!/^image\/(jpeg|png|gif|webp)$/.test(meta.coverType)) throw new HttpError(415, "Unsupported cover");
      return reply.type(meta.coverType).send(createReadStream(storage.coverPath(req.params.id)));
    });

    app.get(`${prefix}/:id/audio`, (req, reply) => serveAudio(req, reply, false));
    app.get(`${prefix}/:id/download`, (req, reply) => serveAudio(req, reply, true));
  }

  async function serveAudio(req, reply, attachment) {
    const { id } = req.params;
    const meta = id ? await storage.readMeta(id) : demo;
    if (!meta) throw new HttpError(404, "Такой ссылки нет.");

    const path = id ? storage.audioPath(id) : demoAudio;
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
      "Cache-Control": id ? revalidate : "public, max-age=31536000, immutable",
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
