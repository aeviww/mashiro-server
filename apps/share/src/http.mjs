export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.statusCode = status;
  }
}

export function sendHtml(reply, html) {
  return reply.type("text/html; charset=utf-8").header(
    "Content-Security-Policy",
    "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
  ).send(html);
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

export function requestBaseUrl(req, config) {
  if (config.publicBase) return config.publicBase;
  const forwarded = config.trustProxy
    ? String(req.headers["x-forwarded-proto"] || "")
    : "";
  const proto =
    forwarded.split(",")[0].trim() || (req.socket.encrypted ? "https" : "http");
  return `${proto}://${req.headers.host}`;
}
