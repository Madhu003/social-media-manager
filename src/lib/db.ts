import "server-only";
import { createClient, type Client, type InArgs } from "@libsql/client";
import fs from "node:fs";
import path from "node:path";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  mime TEXT NOT NULL,
  filename TEXT NOT NULL,
  size INTEGER NOT NULL DEFAULT 0,
  storage TEXT NOT NULL,
  location TEXT NOT NULL,
  source TEXT NOT NULL,
  prompt TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  caption TEXT NOT NULL DEFAULT '',
  media_id TEXT,
  status TEXT NOT NULL,
  scheduled_at TEXT,
  published_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS posts_status_sched ON posts(status, scheduled_at);
CREATE TABLE IF NOT EXISTS post_targets (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  caption TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  external_id TEXT,
  permalink TEXT,
  error TEXT,
  published_at TEXT,
  likes INTEGER, comments INTEGER, shares INTEGER, impressions INTEGER,
  reach INTEGER, saves INTEGER, views INTEGER,
  metrics_updated_at TEXT,
  sync_error TEXT
);
CREATE INDEX IF NOT EXISTS targets_post ON post_targets(post_id);
CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  target_id TEXT NOT NULL REFERENCES post_targets(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  external_id TEXT NOT NULL,
  author TEXT,
  text TEXT NOT NULL,
  like_count INTEGER,
  created_at TEXT,
  fetched_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS comments_target ON comments(target_id);
CREATE TABLE IF NOT EXISTS metric_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target_id TEXT NOT NULL REFERENCES post_targets(id) ON DELETE CASCADE,
  captured_at TEXT NOT NULL,
  likes INTEGER, comments INTEGER, shares INTEGER, impressions INTEGER,
  reach INTEGER, saves INTEGER, views INTEGER
);
CREATE INDEX IF NOT EXISTS snapshots_target ON metric_snapshots(target_id);
CREATE TABLE IF NOT EXISTS activity (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id TEXT,
  platform TEXT,
  level TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ai_jobs (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  prompt TEXT NOT NULL,
  model TEXT NOT NULL,
  status TEXT NOT NULL,
  operation TEXT,
  media_id TEXT,
  error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;

type G = typeof globalThis & { __smmDb?: Promise<Client> };

async function init(): Promise<Client> {
  let url = process.env.DATABASE_URL;
  if (!url) {
    const dir = path.join(process.cwd(), "data");
    fs.mkdirSync(dir, { recursive: true });
    url = `file:${path.join(dir, "app.db")}`;
  }
  const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN });
  await client.executeMultiple(SCHEMA);
  await client.execute("PRAGMA foreign_keys = ON");
  return client;
}

export function db(): Promise<Client> {
  const g = globalThis as G;
  if (!g.__smmDb) {
    g.__smmDb = init().catch((e) => {
      g.__smmDb = undefined;
      throw e;
    });
  }
  return g.__smmDb;
}

/** Run a query and return rows as plain objects. */
export async function query<T>(sql: string, args: InArgs = []): Promise<T[]> {
  const rs = await (await db()).execute({ sql, args });
  return rs.rows.map(
    (row) => Object.fromEntries(rs.columns.map((c, i) => [c, row[i]])) as T,
  );
}

export async function one<T>(sql: string, args: InArgs = []): Promise<T | null> {
  return (await query<T>(sql, args))[0] ?? null;
}

export async function exec(sql: string, args: InArgs = []): Promise<number> {
  const rs = await (await db()).execute({ sql, args });
  return rs.rowsAffected;
}

export const now = () => new Date().toISOString();
export const newId = () => crypto.randomUUID();
