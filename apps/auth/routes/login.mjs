import { attemptLifetime, saveAttempt, takeAttempt } from "../db/attempts.mjs";
import { findUser, hasProvider, linkProfile, loginProfile, sessionLifetime, transaction } from "../db/sessions.mjs";
import { authorizationUrl, fetchProfile } from "../oauth/client.mjs";
import { hash, randomToken } from "../tokens.mjs";

export async function loginRoutes(app, { db, origin, providers, cookies, send }) {
  app.get("/auth/:provider/login", { exposeHeadRoute: false }, (req, reply) => start(req, reply));
  app.post("/auth/:provider/link", async (req, reply) => {
    const user = await findUser(db, req.cookies.session);
    if (!user) return reply.code(401).send();
    if (await hasProvider(db, user.id, req.params.provider)) {
      return reply.code(409).send({ error: "provider_linked" });
    }
    return start(req, reply, hash(req.cookies.session));
  });

  async function start(req, reply, linkSession) {
    const { provider } = req.params;
    const client = providers.get(provider);
    if (!client) return reply.code(503).send({ error: "Provider unavailable" });

    const state = randomToken();
    const verifier = randomToken();
    await saveAttempt(db, provider, state, verifier, linkSession);
    reply.setCookie("oauth_state", state, { ...cookies, maxAge: attemptLifetime });
    if (!linkSession && req.query.connect === "app") {
      reply.setCookie("oauth_connect", state, { ...cookies, maxAge: attemptLifetime });
    }
    const url = new URL(authorizationUrl(client, state, verifier));
    if (linkSession) {
      url.searchParams.set(provider === "yandex" ? "force_confirm" : "prompt", provider === "yandex" ? "yes" : "consent");
      return { url: url.href };
    }
    return reply.redirect(url.href);
  }

  app.get("/auth/:provider/callback", { exposeHeadRoute: false }, async (req, reply) => {
    const { provider } = req.params;
    const client = providers.get(provider);
    const { code, state } = req.query;
    const failed = () => reply.redirect(origin + "/?login=failed");
    if (!client || !state || state !== req.cookies.oauth_state) return failed();

    const attempt = await takeAttempt(db, provider, state);
    const connect = req.cookies.oauth_connect === state;
    reply.clearCookie("oauth_state", cookies);
    reply.clearCookie("oauth_connect", cookies);
    if (!attempt) return failed();
    const failure = attempt.link_session ? () => reply.redirect(origin + "/settings?link=failed") : failed;
    if (attempt.link_session && (!req.cookies.session || hash(req.cookies.session) !== attempt.link_session)) return failed();
    if (typeof code !== "string" || !code) return failure();

    let profile;
    try {
      profile = await fetchProfile(client, code, attempt.verifier, send);
    } catch {
      return failure();
    }
    if (!profile) return failure();

    if (attempt.link_session) {
      const result = await transaction(db, client => linkProfile(client, profile, attempt.link_session));
      return reply.redirect(origin + "/settings?link=" + result + "&provider=" + provider);
    }
    const session = await transaction(db, client => loginProfile(client, profile, req));
    reply.setCookie("session", session, { ...cookies, maxAge: sessionLifetime });
    return reply.redirect(origin + (connect ? "/settings?connect=app#devices" : "/"));
  });
}
