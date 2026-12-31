import { createPrivateKey, createPublicKey, sign } from "node:crypto";

// PKCS#8 header of an Ed25519 key; the 32 secret bytes follow it.
const header = Buffer.from("302e020100300506032b657004220420", "hex");
const lifetime = 12 * 60 * 60;

/** Signs short-lived passes for «Слушать вместе»: the relay checks them without asking this server. */
export function passes(seed) {
  if (!seed) return null;
  const bytes = Buffer.from(seed, "base64url");
  if (bytes.length !== 32) throw new Error("TOGETHER_SEED must be 32 bytes in base64url");
  const key = createPrivateKey({ key: Buffer.concat([header, bytes]), format: "der", type: "pkcs8" });
  const publicKey = createPublicKey(key).export({ format: "der", type: "spki" }).subarray(-32).toString("base64url");
  return {
    publicKey,
    issue(device, person) {
      const exp = Math.floor(Date.now() / 1000) + lifetime;
      const body = Buffer.from(JSON.stringify({ aud: "mashiro-together", key: device, ...person, exp })).toString("base64url");
      return body + "." + sign(null, Buffer.from(body), key).toString("base64url");
    },
  };
}
