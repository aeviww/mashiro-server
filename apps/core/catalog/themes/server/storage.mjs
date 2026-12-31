import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { themeCatalog } from "./schema.mjs";

import collection from "./builtin.json" with { type: "json" };

const builtins = themeCatalog.parse(collection);
const digest = value => createHash("sha256").update(value).digest("hex");

// Colours and pictures make a theme recognizable: a new name or another player height do not.
export function looks({ palette, accent, bundle }) {
  const colors = ["background", "surface", "raised", "hover", "text"].map(key => palette[key]);
  const images = Object.entries(bundle?.images ?? {}).filter(([, data]) => data).sort(([a], [b]) => a < b ? -1 : 1)
    .map(([slot, data]) => [slot, digest(data)]);
  return { colors: digest(JSON.stringify([colors, accent ?? null])), full: digest(JSON.stringify([colors, accent ?? null, images])) };
}
const known = new Map(builtins.map(theme => [looks(theme).colors, theme]));

export function openCatalog(directory) {
  mkdirSync(directory, { recursive: true });
  const db = new DatabaseSync(join(directory, "themes.sqlite"));
  db.exec(`PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS themes (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, author TEXT NOT NULL,
      content TEXT NOT NULL, UNIQUE(owner,content)
    );
    CREATE TABLE IF NOT EXISTS theme_bundles (
      id TEXT PRIMARY KEY REFERENCES themes(id) ON DELETE CASCADE, data TEXT NOT NULL
    )`);
  const columns = new Set(db.prepare("PRAGMA table_info(themes)").all().map(column => column.name));
  // Everything published before the review existed stays public.
  for (const [name, type] of [["status", "TEXT NOT NULL DEFAULT 'approved'"], ["note", "TEXT NOT NULL DEFAULT ''"],
    ["looks", "TEXT"], ["sent_at", "INTEGER"], ["reviewed_at", "INTEGER"]]) {
    if (!columns.has(name)) db.exec(`ALTER TABLE themes ADD COLUMN ${name} ${type}`);
  }
  const unmarked = db.prepare(`SELECT themes.id, content, data FROM themes
    LEFT JOIN theme_bundles bundle ON bundle.id = themes.id WHERE looks IS NULL`).all();
  const mark = db.prepare("UPDATE themes SET looks=? WHERE id=?");
  for (const { id, content, data } of unmarked) {
    mark.run(looks({ ...JSON.parse(content), bundle: data ? JSON.parse(data) : undefined }).full, id);
  }
  db.exec("CREATE INDEX IF NOT EXISTS theme_looks ON themes(looks); CREATE INDEX IF NOT EXISTS theme_status ON themes(status)");

  const list = db.prepare(`SELECT id,author,content, first_value(id) OVER (PARTITION BY owner ORDER BY rowid) AS authorKey
    FROM themes WHERE status='approved' ORDER BY rowid DESC`);
  const insert = db.prepare(`INSERT INTO themes(id,owner,author,content,looks,status,sent_at)
    SELECT ?,?,?,?,?,?,? WHERE (SELECT count(*) FROM themes WHERE owner=? AND status<>'rejected') < 20
    ON CONFLICT(owner,content) DO UPDATE SET status=excluded.status, note='', sent_at=excluded.sent_at
      WHERE status='rejected'`);
  const existing = db.prepare("SELECT id,status FROM themes WHERE owner=? AND content=?");
  const twin = db.prepare(`SELECT id,status,json_extract(content,'$.name') AS name FROM themes
    WHERE looks=? AND owner<>? AND status<>'rejected' ORDER BY status='approved' DESC, rowid LIMIT 1`);
  const attach = db.prepare("INSERT OR IGNORE INTO theme_bundles(id,data) VALUES(?,?)");
  const read = db.prepare("SELECT data FROM theme_bundles JOIN themes USING(id) WHERE id=? AND status='approved'");
  const readAny = db.prepare("SELECT data FROM theme_bundles WHERE id=?");
  const mine = db.prepare(`SELECT id,status,note,sent_at AS sentAt,content FROM themes WHERE owner=? ORDER BY rowid DESC`);
  const byStatus = db.prepare(`SELECT id,owner,author,status,note,sent_at AS sentAt,reviewed_at AS reviewedAt,content,
    (SELECT count(*) FROM themes other WHERE other.owner=themes.owner AND other.status='approved') AS published
    FROM themes WHERE status=? ORDER BY coalesce(sent_at,0) DESC, rowid DESC LIMIT 200`);
  const counts = db.prepare("SELECT status, count(*) AS count FROM themes GROUP BY status");
  const decide = db.prepare("UPDATE themes SET status=?, note=?, reviewed_at=? WHERE id=?");
  const drop = db.prepare("DELETE FROM themes WHERE id=?");
  const dropBundle = db.prepare("DELETE FROM theme_bundles WHERE id=?");
  const unpack = ({ content, ...row }) => ({ ...JSON.parse(content), ...row });

  // The public list is asked for on every visit and changes only when something is reviewed.
  let cached;
  return {
    bundle: id => read.get(id)?.data,
    anyBundle: id => readAny.get(id)?.data,
    close: () => db.close(),
    all: () => cached ??= [...builtins, ...list.all().map(unpack)],
    mine: user => mine.all(String(user.id)).map(unpack),
    review: status => ({ themes: byStatus.all(status).map(unpack),
      counts: Object.fromEntries(counts.all().map(({ status, count }) => [status, count])) }),
    decide(id, status, note) {
      cached = undefined;
      return decide.run(status, note, Date.now(), id).changes > 0;
    },
    remove(id) {
      cached = undefined;
      dropBundle.run(id);
      return drop.run(id).changes > 0;
    },
    /** Returns `{ id, status }`, `{ twin }` for a theme that is already there, or nothing over the limit. */
    publish(user, theme) {
      const owner = String(user.id);
      const { bundle, ...metadata } = theme;
      const { colors, full } = looks(theme);
      const builtin = known.get(colors);
      if (builtin) return { twin: { id: builtin.id, name: builtin.name } };
      const data = bundle && JSON.stringify(bundle);
      if (data) metadata.bundleHash = digest(data);
      const content = JSON.stringify(metadata);
      cached = undefined;
      db.exec("BEGIN IMMEDIATE");
      try {
        const same = twin.get(full, owner);
        if (!same) {
          insert.run(randomUUID(), owner, user.name.trim().slice(0, 48), content, full,
            user.admin ? "approved" : "pending", Date.now(), owner);
        }
        const row = same ? undefined : existing.get(owner, content);
        if (row && data) attach.run(row.id, data);
        db.exec("COMMIT");
        // A theme under review is a secret of its author: only say that it exists.
        return same ? { twin: same.status === "approved" ? { id: same.id, name: same.name } : {} } : row;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}
