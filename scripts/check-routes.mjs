import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = mkdtempSync(join(tmpdir(), "mashiro-routes-"));
const file = join(dir, "coverage.jsonl");
try {
  const cwd = fileURLToPath(new URL("../", import.meta.url));
  const tests = JSON.parse(readFileSync(join(cwd, "package.json"), "utf8")).scripts.test;
  if (!tests.startsWith("node --test ")) throw new Error("Unexpected test runner");
  const run = spawnSync(process.execPath, ["--import", "./scripts/route-coverage.mjs", ...tests.split(" ").slice(1)], {
    cwd, stdio: "inherit", env: { ...process.env, MASHIRO_ROUTE_CHECK: file },
  });
  if (run.status !== 0) throw new Error("Tests failed");
  const routes = new Map();
  for (const line of readFileSync(file, "utf8").trim().split("\n")) {
    const [method, pattern, status] = JSON.parse(line);
    const key = method + " " + pattern;
    if (!routes.has(key)) routes.set(key, new Set());
    if (status) routes.get(key).add(status);
  }
  let covered = 0;
  for (const key of [...routes.keys()].sort()) {
    const codes = [...routes.get(key)].sort();
    console.log(key, codes.join(", ") || "MISSING");
    if (codes.length) covered++;
  }
  console.log("Covered", covered, "/", routes.size);
  if (!covered || covered !== routes.size) process.exitCode = 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
