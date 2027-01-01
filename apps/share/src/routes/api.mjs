import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import sharp from "sharp";
import { isAuthorized } from "../auth.mjs";
import { HttpError } from "../http.mjs";
import { sourceLink } from "../media.mjs";
import {
  clientIp,
  createAmountLimiter,
  createCountLimiter,
} from "../rateLimit.mjs";

function text(value, limit = 300) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, limit);
}

const digest = value => createHash("sha256").update(value).digest();

function duration(value) {
  const seconds = Math.round(Number(value) || 0);
  return Math.max(0, Math.min(seconds, 24 * 60 * 60));
}

function tooManyRequests(res, result) {
  res.header("Retry-After", String(result.retryAfter || 60));
  throw new HttpError(429, "Слишком много запросов. Попробуй позже.");
}

export async function apiRoutes(app, { config, storage }) {
  const apiLimit = createCountLimiter(config.rateLimit.api);
  const createLimit = createCountLimiter(config.rateLimit.create);
  const uploadLimit = createCountLimiter(config.rateLimit.upload);
  const uploadBytesLimit = createAmountLimiter(config.rateLimit.uploadBytes);

  app.addHook("onRequest", async (req, reply) => {
    const ip = clientIp(req, config);
    const limit = apiLimit.take(ip);
    if (!limit.ok) tooManyRequests(reply, limit);
    if (!isAuthorized(req, config.token)) throw new HttpError(401, "unauthorized");
    reply.header("Cache-Control", "no-store");
    if (req.params.id && !config.idPattern.test(req.params.id)) {
      throw new HttpError(400, "bad id");
    }
    if (req.params.id) {
      const token = req.headers["x-track-token"];
      if (!token || !/^[\w-]{43}$/.test(token)) throw new HttpError(403, "forbidden");
      const meta = await storage.readMeta(req.params.id);
      if (!/^[a-f0-9]{64}$/.test(meta?.writeHash) ||
          !timingSafeEqual(digest(token), Buffer.from(meta.writeHash, "hex"))) {
        throw new HttpError(403, "forbidden");
      }
    }
  });

  app.post("/api/tracks", { bodyLimit: 64 * 1024 }, async (req, reply) => {
    const limit = createLimit.take(clientIp(req, config));
    if (!limit.ok) tooManyRequests(reply, limit);

    const body = req.body ?? {};
    const writeToken = randomBytes(32).toString("base64url");
    const id = await storage.create({
      writeHash: digest(writeToken).toString("hex"),
      title: text(body.title) || "Без названия",
      artist: text(body.artist),
      album: text(body.album),
      duration: duration(body.duration),
      sourceUrl: sourceLink(body.sourceUrl),
    });
    return reply.code(201).send({
      id, writeToken,
      url: `${config.publicBase}/share/t/${id}`,
    });
  });

  app.addContentTypeParser("*", { parseAs: "buffer" }, (req, body, done) => done(null, body));

  async function checkQuota(req, reply) {
    const ip = clientIp(req, config);
    const limit = uploadLimit.take(ip);
    if (!limit.ok) tooManyRequests(reply, limit);
    const size = Number(req.headers["content-length"]);
    if (size > 0) {
      const quota = uploadBytesLimit.take(ip, size);
      if (!quota.ok) tooManyRequests(reply, quota);
    }
  }

  app.put("/api/tracks/:id/audio", {
    bodyLimit: config.maxAudioBytes,
    onRequest: checkQuota,
  }, async (req, reply) => {
    const body = req.body;
    if (!Buffer.isBuffer(body) || !body.length) throw new HttpError(400, "Пустой файл");
    if (!Number(req.headers["content-length"])) {
      const quota = uploadBytesLimit.take(clientIp(req, config), body.length);
      if (!quota.ok) tooManyRequests(reply, quota);
    }
    const codec = text(req.query.codec, 40) || "mp3";
    const meta = await storage.saveAudio(req.params.id, body, codec);
    if (!meta) throw new HttpError(404, "Трек не найден");
    return { ok: true, bytes: body.length };
  });

  app.put("/api/tracks/:id/cover", { bodyLimit: config.maxCoverBytes }, async (req) => {
    const body = req.body;
    if (!Buffer.isBuffer(body) || !body.length) throw new HttpError(400, "Пустой файл");
    const options = { limitInputPixels: 16_777_216, failOn: "warning" };
    let contentType;
    try {
      const { format, pages } = await sharp(body, options).metadata();
      if (!["png", "jpeg", "webp", "gif"].includes(format) || pages > 1) throw new Error();
      await sharp(body, options).resize(1, 1).toBuffer();
      contentType = "image/" + format;
    } catch {
      throw new HttpError(415, "Некорректная обложка");
    }
    const meta = await storage.saveCover(req.params.id, body, contentType);
    if (!meta) throw new HttpError(404, "Трек не найден");
    return { ok: true, bytes: body.length };
  });

  app.delete("/api/tracks/:id", async (req) => {
    const { id } = req.params;
    if (!await storage.readMeta(id)) throw new HttpError(404, "Трек не найден");
    await storage.remove(id);
    return { ok: true };
  });
}
