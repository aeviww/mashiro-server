import { createAuth } from "./auth.mjs";
import { claimAdmin } from "./db/admins.mjs";
import { connect } from "./db/connect.mjs";

const db = await connect(process.env.DATABASE_URL);
await claimAdmin(db, process.env.ADMIN_HANDLE || "id065da7bf0259");
const app = createAuth({ db });
app.addHook("onClose", async () => db.end());

const address = await app.listen({
  host: "127.0.0.1",
  port: Number(process.env.AUTH_PORT || 3002),
});
console.log("Auth listening on", address);
