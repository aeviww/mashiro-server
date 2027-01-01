import {
  generateAuthenticationOptions, generateRegistrationOptions,
  verifyAuthenticationResponse, verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { deviceName, findUser, issueSession, sessionLifetime, transaction } from "../db/sessions.mjs";
import { hash, randomToken } from "../tokens.mjs";

export async function passkeyRoutes(app, { db, origin, cookies }) {
  const rpID = new URL(origin).hostname;
  const verification = { expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true };

  app.post("/auth/passkeys/:mode/options", async (req, reply) => {
    const { mode } = req.params;
    let options;
    let session = null;
    if (mode === "register") {
      const user = await findUser(db, req.cookies.session);
      if (!user) return reply.code(401).send();
      session = hash(req.cookies.session);
      const account = await db.query("SELECT user_handle FROM mashiro_auth.accounts WHERE id = $1", [user.id]);
      const keys = await db.query("SELECT id FROM mashiro_auth.passkeys WHERE account_id = $1", [user.id]);
      options = await generateRegistrationOptions({
        rpID, rpName: "mashiro", userName: user.name + " · " + user.id,
        userDisplayName: user.name, userID: new TextEncoder().encode(account.rows[0].user_handle),
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
        excludeCredentials: keys.rows,
      });
    } else if (mode === "login") {
      options = await generateAuthenticationOptions({ rpID, userVerification: "required" });
    } else return reply.code(404).send();

    const browser = randomToken();
    await db.query(`INSERT INTO mashiro_auth.challenges (browser_hash, kind, challenge, session_hash)
      VALUES ($1, $2, $3, $4)`, [hash(browser), mode, options.challenge, session]);
    reply.setCookie("webauthn", browser, { ...cookies, maxAge: 120 });
    return options;
  });

  app.post("/auth/passkeys/:mode/verify", async (req, reply) => {
    const { mode } = req.params;
    const response = req.body;
    if (!["login", "register"].includes(mode) || !req.cookies.webauthn || typeof response?.id !== "string") {
      return reply.code(400).send();
    }
    const result = await db.query(`DELETE FROM mashiro_auth.challenges
      WHERE browser_hash = $1 AND kind = $2 AND expires_at > now() RETURNING *`,
      [hash(req.cookies.webauthn), mode]);
    reply.clearCookie("webauthn", cookies);
    const attempt = result.rows[0];
    if (!attempt) return reply.code(401).send();
    const params = { ...verification, response, expectedChallenge: attempt.challenge };

    if (mode === "register") {
      if (!req.cookies.session || hash(req.cookies.session) !== attempt.session_hash) return reply.code(401).send();
      const verified = await verifyRegistrationResponse(params).catch(() => null);
      if (!verified?.verified) return reply.code(400).send();
      const key = verified.registrationInfo.credential;
      const saved = await db.query(`INSERT INTO mashiro_auth.passkeys (account_id, id, public_key, counter, device)
        SELECT account_id, $2, $3, $4, $5 FROM mashiro_auth.sessions
        WHERE token_hash = $1 AND expires_at > now() ON CONFLICT DO NOTHING`,
        [attempt.session_hash, key.id, Buffer.from(key.publicKey), key.counter, deviceName(req)]);
      return reply.code(saved.rowCount ? 204 : 409).send();
    }

    const token = await transaction(db, async client => {
      const keys = await client.query("SELECT * FROM mashiro_auth.passkeys WHERE id = $1 FOR UPDATE", [response.id]);
      const key = keys.rows[0];
      if (!key) return;
      const verified = await verifyAuthenticationResponse({
        ...params, credential: { id: key.id, publicKey: new Uint8Array(key.public_key), counter: Number(key.counter) },
      }).catch(() => null);
      if (!verified?.verified) return;
      await client.query("UPDATE mashiro_auth.passkeys SET counter = $1 WHERE id = $2",
        [verified.authenticationInfo.newCounter, key.id]);
      return issueSession(client, key.account_id, req, "passkey");
    });
    if (!token) return reply.code(401).send();
    reply.setCookie("session", token, { ...cookies, maxAge: sessionLifetime });
    return reply.code(204).send();
  });
}
