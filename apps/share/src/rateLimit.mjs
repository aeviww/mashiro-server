import { isIP } from "node:net";
function createBuckets(windowMs) {
  const buckets = new Map();
  let operations = 0;

  function bucket(key) {
    const now = Date.now();
    let current = buckets.get(key);
    if (!current || now - current.start >= windowMs) {
      current = { start: now, count: 0, bytes: 0 };
      if (buckets.size >= 10000 && !buckets.has(key)) buckets.delete(buckets.keys().next().value);
      buckets.set(key, current);
    }

    operations += 1;
    if (operations % 1000 === 0) {
      for (const [id, value] of buckets) {
        if (now - value.start >= windowMs) buckets.delete(id);
      }
    }

    return current;
  }

  return bucket;
}

function retryAfterSeconds(windowMs, start) {
  return Math.max(1, Math.ceil((windowMs - (Date.now() - start)) / 1000));
}

export function createCountLimiter({ windowMs, max }) {
  const bucket = createBuckets(windowMs);

  return {
    take(key) {
      if (max <= 0) return { ok: true, retryAfter: 0 };
      const current = bucket(key);
      if (current.count >= max) {
        return {
          ok: false,
          retryAfter: retryAfterSeconds(windowMs, current.start),
        };
      }
      current.count += 1;
      return { ok: true, retryAfter: 0 };
    },
  };
}

export function createAmountLimiter({ windowMs, max }) {
  const bucket = createBuckets(windowMs);

  return {
    take(key, amount) {
      if (max <= 0) return { ok: true, retryAfter: 0 };
      const current = bucket(key);
      if (current.bytes + amount > max) {
        return {
          ok: false,
          retryAfter: retryAfterSeconds(windowMs, current.start),
        };
      }
      current.bytes += amount;
      return { ok: true, retryAfter: 0 };
    },
  };
}

export function clientIp(req, config) {
  const address = (req.socket.remoteAddress || "unknown").replace(/^::ffff:/, "");
  if (config.trustProxy && (address === "127.0.0.1" || address === "::1")) {
    const forwarded = String(req.headers["x-forwarded-for"] || "").split(",").at(-1).trim();
    if (isIP(forwarded)) return forwarded;
  }
  return address;
}
