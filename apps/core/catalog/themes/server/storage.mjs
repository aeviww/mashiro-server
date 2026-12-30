import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { themeCatalog } from "./schema.mjs";

const builtins = themeCatalog.parse(JSON.parse(readFileSync(new URL("./builtin.json", import.meta.url))));

export function openCatalog(directory) {
  mkdirSync(directory, { recursive: true });
  const db = new DatabaseSync(join(directory, "themes.sqlite"));
  db.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS themes (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, author TEXT NOT NULL,
      content TEXT NOT NULL, UNIQUE(owner,content)
    )`);
  const list = db.prepare("SELECT id,author,content, first_value(id) OVER (PARTITION BY owner ORDER BY rowid) AS authorKey FROM themes ORDER BY rowid DESC");
  const insert = db.prepare(`INSERT INTO themes(id,owner,author,content)
    SELECT ?,?,?,? WHERE (SELECT count(*) FROM themes WHERE owner=?) < 20
    ON CONFLICT(owner,content) DO NOTHING`);
  const existing = db.prepare("SELECT id FROM themes WHERE owner=? AND content=?");
  return {
    close: () => db.close(),
    all: () => [...builtins, ...list.all().map(({ id, author, authorKey, content }) =>
      ({ id, author, authorKey, ...JSON.parse(content) }))],
    publish(user, theme) {
      const owner = String(user.id);
      const content = JSON.stringify(theme);
      insert.run(randomUUID(), owner, user.name.trim().slice(0, 48), content, owner);
      return existing.get(owner, content);
    },
  };
}
