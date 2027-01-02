import { createHash, randomBytes } from "node:crypto";

export function randomToken() {
  return randomBytes(32).toString("base64url");
}

export function hash(value) {
  return createHash("sha256").update(value).digest("base64url");
}

export function validToken(value) {
  return typeof value === "string" && value.length === 43 && !/[^A-Za-z0-9_-]/.test(value);
}

export function appBearer(value) {
  if (typeof value !== "string" || !value.startsWith("Bearer ")) return null;
  const token = value.slice(7);
  return validToken(token) ? token : null;
}

export function ticketBody(value, fields = []) {
  return value !== null && typeof value === "object" && !Array.isArray(value) &&
    Object.hasOwn(value, "ticket") && validToken(value.ticket) &&
    Object.keys(value).every(key => key === "ticket" || fields.includes(key));
}
