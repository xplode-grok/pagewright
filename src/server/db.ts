import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export type Db = DatabaseSync;

export function openDb(dataDir: string): Db {
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, "pagewright.sqlite"));
  db.exec("PRAGMA foreign_keys = ON");
  db.exec("PRAGMA journal_mode = WAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      issuer TEXT NOT NULL,
      subject TEXT NOT NULL,
      display_name TEXT NOT NULL,
      email TEXT,
      is_admin INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      UNIQUE (issuer, subject)
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      csrf TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS oauth_pending (
      state TEXT PRIMARY KEY,
      nonce TEXT NOT NULL,
      verifier TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      browser_hash TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS spaces (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS memberships (
      space_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL,
      PRIMARY KEY (space_id, user_id),
      FOREIGN KEY (space_id) REFERENCES spaces(id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS pages (
      id TEXT PRIMARY KEY,
      space_id TEXT NOT NULL,
      parent_id TEXT,
      slug TEXT NOT NULL,
      title TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      current_version_id TEXT,
      FOREIGN KEY (space_id) REFERENCES spaces(id)
    );
    CREATE TABLE IF NOT EXISTS versions (
      id TEXT PRIMARY KEY,
      page_id TEXT NOT NULL,
      parent_version_id TEXT,
      source TEXT NOT NULL,
      manifest TEXT NOT NULL,
      bundle TEXT NOT NULL,
      bundle_hash TEXT NOT NULL,
      guidelines_version TEXT NOT NULL,
      status TEXT NOT NULL,
      pushed_by TEXT NOT NULL,
      pushed_token_id TEXT,
      check_results TEXT NOT NULL,
      created_at TEXT NOT NULL,
      reject_reason TEXT,
      FOREIGN KEY (page_id) REFERENCES pages(id)
    );
    CREATE TABLE IF NOT EXISTS mcp_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      space_id TEXT NOT NULL,
      name TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at INTEGER NOT NULL,
      revoked_at INTEGER,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (space_id) REFERENCES spaces(id)
    );
    CREATE TABLE IF NOT EXISTS page_kv (
      page_id TEXT NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (page_id, key)
    );
    CREATE TABLE IF NOT EXISTS audit (
      id TEXT PRIMARY KEY,
      at TEXT NOT NULL,
      actor_user_id TEXT,
      actor_token_id TEXT,
      action TEXT NOT NULL,
      space_id TEXT,
      page_id TEXT,
      detail TEXT NOT NULL
    );
  `);
  const pendingCols = db.prepare(`PRAGMA table_info(oauth_pending)`).all() as Array<{ name: string }>;
  if (!pendingCols.some((column) => column.name === "browser_hash")) {
    db.exec(`ALTER TABLE oauth_pending ADD COLUMN browser_hash TEXT NOT NULL DEFAULT ''`);
  }
  return db;
}

export function nowIso(): string {
  return new Date().toISOString();
}
