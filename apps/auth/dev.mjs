import { spawn } from "node:child_process";
import { once } from "node:events";
import { resolve } from "node:path";
import { startPostgres } from "./db/local.mjs";

let postgres;
if (!process.env.DATABASE_URL) {
  const port = Number(process.env.POSTGRES_PORT || 5433);
  postgres = await startPostgres(resolve(".postgres"), port);
  process.env.DATABASE_URL = postgres.connectionString;
  console.log("PostgreSQL listening on 127.0.0.1:" + port);
}

const server = spawn(process.execPath, ["--watch", "server.mjs"], { stdio: "inherit" });
const [code] = await once(server, "exit");
await postgres?.stop();
process.exitCode = code ?? 1;
