import { findUser, revokeSession } from "../db/sessions.mjs";

export async function sessionRoutes(app, { db, origin, providers, cookies }) {
  app.get("/auth/session", async req => {
    const user = await findUser(db, req.cookies.session);
    return { user, providers: [...providers.keys()] };
  });

  app.post("/auth/logout", async (req, reply) => {
    if (req.headers.origin !== origin) return reply.code(403).send();
    await revokeSession(db, req.cookies.session);
    reply.clearCookie("session", cookies);
    return reply.code(204).send();
  });
}
