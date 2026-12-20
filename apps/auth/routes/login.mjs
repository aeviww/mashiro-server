import { attemptLifetime, saveAttempt, takeAttempt } from "../db/attempts.mjs";
import { createSession, sessionLifetime } from "../db/sessions.mjs";
import { authorizationUrl, fetchProfile } from "../oauth/client.mjs";
import { randomToken } from "../tokens.mjs";

export async function loginRoutes(app, { db, origin, providers, cookies, send }) {
  app.get("/auth/:provider/login", async (req, reply) => {
    const { provider } = req.params;
    const client = providers.get(provider);
    if (!client) return reply.code(503).send({ error: "Provider unavailable" });

    const state = randomToken();
    const verifier = randomToken();
    await saveAttempt(db, provider, state, verifier);
    reply.setCookie("oauth_state", state, { ...cookies, maxAge: attemptLifetime });
    return reply.redirect(authorizationUrl(client, state, verifier));
  });

  app.get("/auth/:provider/callback", async (req, reply) => {
    const { provider } = req.params;
    const client = providers.get(provider);
    const { code, state } = req.query;
    const failed = () => reply.redirect(origin + "/?login=failed");
    if (!client || !state || state !== req.cookies.oauth_state) return failed();

    const attempt = await takeAttempt(db, provider, state);
    reply.clearCookie("oauth_state", cookies);
    if (!attempt || typeof code !== "string" || !code) return failed();

    let profile;
    try {
      profile = await fetchProfile(client, code, attempt.verifier, send);
    } catch {
      return failed();
    }
    if (!profile) return failed();

    const session = await createSession(db, profile, req.cookies.session);
    reply.setCookie("session", session, { ...cookies, maxAge: sessionLifetime });
    return reply.redirect(origin + "/");
  });
}
