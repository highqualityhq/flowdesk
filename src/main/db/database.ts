import Database from 'better-sqlite3'
import { app } from 'electron'
import { join } from 'path'
import { mkdirSync } from 'fs'

const MIGRATIONS: string[] = [
  // 001 — initial schema
  `
  CREATE TABLE settings (
    key        TEXT PRIMARY KEY,
    value      TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE dictionary_entries (
    id          INTEGER PRIMARY KEY,
    phrase      TEXT NOT NULL UNIQUE,
    sounds_like TEXT,
    weight      INTEGER NOT NULL DEFAULT 1 CHECK (weight BETWEEN 1 AND 5),
    enabled     INTEGER NOT NULL DEFAULT 1,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE replacements (
    id             INTEGER PRIMARY KEY,
    match          TEXT NOT NULL,
    replace_with   TEXT NOT NULL,
    is_regex       INTEGER NOT NULL DEFAULT 0,
    case_sensitive INTEGER NOT NULL DEFAULT 0,
    stage          TEXT NOT NULL DEFAULT 'post' CHECK (stage IN ('pre','post')),
    sort_order     INTEGER NOT NULL DEFAULT 0,
    enabled        INTEGER NOT NULL DEFAULT 1,
    created_at     TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE snippets (
    id             INTEGER PRIMARY KEY,
    name           TEXT NOT NULL,
    trigger_phrase TEXT NOT NULL UNIQUE,
    content        TEXT NOT NULL,
    enabled        INTEGER NOT NULL DEFAULT 1,
    created_at     TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE app_profiles (
    id             INTEGER PRIMARY KEY,
    app_id         TEXT NOT NULL UNIQUE,
    app_name       TEXT,
    style_prompt   TEXT,
    tone           TEXT NOT NULL DEFAULT 'default'
                     CHECK (tone IN ('default','formal','casual','technical')),
    cleanup_level  TEXT NOT NULL DEFAULT 'full'
                     CHECK (cleanup_level IN ('off','light','full')),
    injection_mode TEXT NOT NULL DEFAULT 'paste'
                     CHECK (injection_mode IN ('paste','type')),
    enabled        INTEGER NOT NULL DEFAULT 1,
    created_at     TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE history (
    id             INTEGER PRIMARY KEY,
    raw_transcript TEXT NOT NULL,
    final_text     TEXT NOT NULL,
    app_id         TEXT,
    app_name       TEXT,
    audio_ms       INTEGER,
    asr_ms         INTEGER,
    llm_ms         INTEGER,
    total_ms       INTEGER,
    used_fallback  INTEGER NOT NULL DEFAULT 0,
    created_at     TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX idx_history_created ON history(created_at DESC);
  CREATE INDEX idx_history_app ON history(app_id);

  INSERT INTO app_profiles (app_id, app_name, tone, cleanup_level, injection_mode)
  VALUES ('*', 'Default (all apps)', 'default', 'full', 'paste');
  `
]

export function initDatabase(): Database.Database {
  const dir = app.getPath('userData')
  mkdirSync(dir, { recursive: true })
  const db = new Database(join(dir, 'flowdesk.db'))
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`)

  const applied = new Set(
    (db.prepare('SELECT version FROM schema_migrations').all() as { version: number }[]).map(
      (r) => r.version
    )
  )
  const run = db.transaction((version: number, sql: string) => {
    db.exec(sql)
    db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(version)
  })
  MIGRATIONS.forEach((sql, i) => {
    const version = i + 1
    if (!applied.has(version)) run(version, sql)
  })
  return db
}
