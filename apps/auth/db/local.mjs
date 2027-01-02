import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";

export async function startPostgres(directory, port) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const passwordFile = join(directory, "password");
  const databaseDir = join(directory, "data");

  if (!existsSync(passwordFile)) {
    await writeFile(passwordFile, randomBytes(32).toString("hex"), { flag: "wx", mode: 0o600 });
  }
  const password = await readFile(passwordFile, "utf8");
  const postgres = new EmbeddedPostgres({
    databaseDir,
    port,
    user: "mashiro",
    password,
    authMethod: "scram-sha-256",
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    postgresFlags: ["-h", "127.0.0.1", "-c", "unix_socket_directories="],
    autoRehydrateSymlinks: true,
    onLog(message) {
      if (/ERROR|FATAL|PANIC/.test(message)) console.error(message);
    },
  });

  if (!existsSync(join(databaseDir, "PG_VERSION"))) {
    await postgres.initialise();
  }
  await postgres.start();
  return {
    connectionString: `postgresql://mashiro:${password}@127.0.0.1:${port}/postgres`,
    stop: () => postgres.stop(),
  };
}
