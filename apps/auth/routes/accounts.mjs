import { lockProfile, removePasskey, selectPrimary, unlinkAccount } from "../db/accounts.mjs";
import { findUser, transaction } from "../db/sessions.mjs";

export async function accountRoutes(app, { db }) {
  // Lock the profile so simultaneous removals share the same last-method check.
  function change(action) {
    return async (req, reply) => {
      const status = await transaction(db, async client => {
        const user = await findUser(client, req.cookies.session);
        if (!user) return 401;
        await lockProfile(client, user.id);
        return action(client, user.id, req.params.id);
      });
      if (status === 409) return reply.code(status).send({ error: "last_login_method" });
      return reply.code(status).send();
    };
  }

  app.post("/auth/accounts/:id/primary", change(async (client, accountId, identityId) =>
    await selectPrimary(client, accountId, identityId) ? 204 : 404));
  app.delete("/auth/accounts/:id", change(unlinkAccount));
  app.delete("/auth/passkeys/:id", change(removePasskey));
}
