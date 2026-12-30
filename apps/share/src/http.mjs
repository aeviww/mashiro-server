import { randomBytes } from "node:crypto";
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.statusCode = status;
  }
}

export function sendHtml(reply, render) {
  const nonce = randomBytes(18).toString("base64");
  return reply.type("text/html; charset=utf-8").header(
    "Content-Security-Policy",
    `default-src 'none'; img-src 'self' data:; media-src 'self'; font-src 'self'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
  ).send(render(nonce));
}

export function parseRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(header || "").trim());
  if (!match) return null;
  const [, from, to] = match;
  if (!from && !to) return { invalid: true };

  let start = from ? Number(from) : size - Number(to);
  let end = to ? Number(to) : size - 1;
  start = Math.max(0, start);
  end = Math.min(size - 1, end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end) {
    return { invalid: true };
  }
  return { start, end };
}
