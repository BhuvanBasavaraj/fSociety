import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

export function openStore(folder = process.env.FSOCIETY_DATA || ".data") {
  mkdirSync(folder, {recursive:true, mode:0o700});
  const db = new DatabaseSync(join(folder, "board.sqlite"));
  db.exec(`
    PRAGMA busy_timeout=5000;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS users (
      name TEXT PRIMARY KEY, salt TEXT NOT NULL, hash BLOB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      digest TEXT PRIMARY KEY, name TEXT REFERENCES users(name), expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS threads (
      id TEXT PRIMARY KEY, channel TEXT, title TEXT, excerpt TEXT, body_text TEXT,
      media_url TEXT, is_explicit INTEGER, created_at TEXT, username TEXT REFERENCES users(name),
      legacy_author TEXT, signal INTEGER DEFAULT 0, noise INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS replies (
      id TEXT PRIMARY KEY, thread_id TEXT REFERENCES threads(id), content TEXT,
      created_at TEXT, username TEXT REFERENCES users(name), legacy_author TEXT
    );
    CREATE INDEX IF NOT EXISTS discussion ON replies(thread_id,created_at);
    CREATE INDEX IF NOT EXISTS posts_by_user ON threads(username,created_at);
    CREATE INDEX IF NOT EXISTS comments_by_user ON replies(username,created_at);
  `);
  return db;
}

const derive = promisify(scrypt);
const digest = token => createHash("sha256").update(token).digest("hex");
export const lifetime = 30 * 86400;
export function viewer(db, token) {
  return db.prepare("SELECT name FROM sessions WHERE digest=? AND expires>?")
    .get(digest(token),Date.now())?.name ?? null;
}
export function revoke(db, token) {
  db.prepare("DELETE FROM sessions WHERE digest=? OR expires<=?").run(digest(token),Date.now());
}

export async function authenticate(db, register, name, password, previous) {
  const user = db.prepare("SELECT salt,hash FROM users WHERE name=?").get(name);
  const salt = user?.salt ?? randomBytes(16).toString("hex");
  const key = await derive(password, salt, 64, {N:131072, r:8, p:1, maxmem:160*1024*1024});
  if (register) {
    const result = db.prepare("INSERT OR IGNORE INTO users VALUES (?,?,?)").run(name,salt,key);
    if (!result.changes) return null;
  } else if (!user || !timingSafeEqual(user.hash,key)) return null;
  const token = randomBytes(32).toString("hex");
  revoke(db,previous);
  db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(digest(token),name,Date.now()+lifetime*1000);
  return token;
}

export function historyFor(db, name) {
  if (!db.prepare("SELECT 1 FROM users WHERE name=?").get(name)) return null;
  const threads = db.prepare(`SELECT id,title,channel,created_at FROM threads
    WHERE username=? ORDER BY created_at DESC`).all(name);
  const comments = db.prepare(`SELECT r.id,thread_id,content,r.created_at,r.username,
    r.legacy_author,t.title,t.channel,t.username AS owner
    FROM replies r JOIN threads t ON t.id=r.thread_id
    WHERE r.username=? OR t.username=? ORDER BY r.created_at DESC`).all(name,name);
  return {threads,comments};
}
