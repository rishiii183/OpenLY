import fs from "node:fs";
import path from "node:path";
import { getConfig } from "./env";

type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

interface SqliteStatement {
  run: (...params: unknown[]) => unknown;
  get: (...params: unknown[]) => { value: string; expires_at: number } | undefined;
  all: () => Array<{ key: string }>;
}

interface SqliteDb {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatement;
}

const memoryStore = new Map<string, CacheEntry<unknown>>();
let dbInstance: SqliteDb | null | undefined;

function getDb(): SqliteDb | null {
  if (dbInstance !== undefined) return dbInstance;
  try {
    // process.getBuiltinModule bypasses bundler static resolution when running under Next.js.
    const getBuiltin = (process as NodeJS.Process & { getBuiltinModule?: (id: string) => unknown })
      .getBuiltinModule;
    const sqlite = (getBuiltin ? getBuiltin("node:sqlite") : undefined) as
      | { DatabaseSync: new (path: string) => SqliteDb }
      | undefined;
    if (!sqlite?.DatabaseSync) {
      dbInstance = null;
      return null;
    }
    const dir = path.join(process.cwd(), ".openly-cache");
    fs.mkdirSync(dir, { recursive: true });
    const db = new sqlite.DatabaseSync(path.join(dir, "openly.db"));
    db.exec(`
      CREATE TABLE IF NOT EXISTS kv_cache (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      );
    `);
    dbInstance = db;
    return dbInstance;
  } catch {
    dbInstance = null;
    return null;
  }
}

export function getCached<T>(key: string): T | null {
  const now = Date.now();
  const mem = memoryStore.get(key);
  if (mem) {
    if (mem.expiresAt > now) {
      return mem.value as T;
    }
    memoryStore.delete(key);
  }

  const db = getDb();
  if (!db) return null;

  try {
    const row = db.prepare("SELECT value, expires_at FROM kv_cache WHERE key = ?").get(key);
    if (!row) return null;
    if (row.expires_at <= now) {
      db.prepare("DELETE FROM kv_cache WHERE key = ?").run(key);
      return null;
    }
    const parsed = JSON.parse(row.value) as T;
    memoryStore.set(key, { value: parsed, expiresAt: row.expires_at });
    return parsed;
  } catch {
    return null;
  }
}

export function getStaleCached<T>(key: string): T | null {
  const mem = memoryStore.get(key);
  if (mem) return mem.value as T;

  const db = getDb();
  if (!db) return null;

  try {
    const row = db.prepare("SELECT value FROM kv_cache WHERE key = ?").get(key) as
      | { value: string }
      | undefined;
    if (!row) return null;
    return JSON.parse(row.value) as T;
  } catch {
    return null;
  }
}

export function setCached<T>(key: string, value: T, ttlSeconds?: number): void {
  const ttl = ttlSeconds ?? getConfig().cacheTtlSeconds;
  const expiresAt = Date.now() + ttl * 1000;
  memoryStore.set(key, { value, expiresAt });

  const db = getDb();
  if (!db) return;

  try {
    db.prepare(
      `INSERT INTO kv_cache (key, value, expires_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at`,
    ).run(key, JSON.stringify(value), expiresAt);
  } catch {
    // Non-fatal: in-memory cache already holds the entry.
  }
}

export function cacheStats(): { backend: "sqlite" | "memory"; entries: number } {
  const db = getDb();
  if (!db) {
    return { backend: "memory", entries: memoryStore.size };
  }
  try {
    const rows = db.prepare("SELECT key FROM kv_cache").all();
    return { backend: "sqlite", entries: rows.length };
  } catch {
    return { backend: "memory", entries: memoryStore.size };
  }
}
