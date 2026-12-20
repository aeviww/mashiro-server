import { createHash, randomBytes } from "node:crypto";

export function randomToken() {
  return randomBytes(32).toString("base64url");
}

export function hash(value) {
  return createHash("sha256").update(value).digest("base64url");
}
