import { readFile } from "node:fs/promises";
import pg from "pg";

export async function connect(connectionString) {
  if (!connectionString) throw new Error("Set DATABASE_URL or use bun run dev");

  const schema = await readFile(new URL("./schema.sql", import.meta.url), "utf8");
  const pool = new pg.Pool({
    connectionString,
    application_name: "mashiro-auth",
    connectionTimeoutMillis: 5000,
  });
  pool.on("error", error => console.error("PostgreSQL connection failed", error.message));

  try {
    await pool.query(schema);
    return pool;
  } catch (error) {
    await pool.end();
    throw error;
  }
}
