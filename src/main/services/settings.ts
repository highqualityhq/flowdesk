import type { Database } from 'better-sqlite3'
import { app } from 'electron'
import { join } from 'path'
import type { AppSettings } from '../../shared/types'

export function defaultSettings(): AppSettings {
  return {
    hotkey: 'RightAlt',
    whisperServerPath: '',
    whisperModelPath: join(app.getPath('userData'), 'models', 'ggml-base.en.bin'),
    whisperPort: 8178,
    ollamaUrl: 'http://127.0.0.1:11434',
    ollamaModel: 'qwen2.5:3b-instruct',
    llmDeadlineMs: 1500,
    cleanupEnabled: true,
    keepMicOpen: true,
    minHoldMs: 350,
    historyRetentionDays: 30
  }
}

export class SettingsService {
  private cache: AppSettings

  constructor(private db: Database) {
    this.cache = { ...defaultSettings(), ...this.loadAll() }
  }

  private loadAll(): Partial<AppSettings> {
    const rows = this.db.prepare('SELECT key, value FROM settings').all() as {
      key: string
      value: string
    }[]
    const out: Record<string, unknown> = {}
    for (const r of rows) {
      try {
        out[r.key] = JSON.parse(r.value)
      } catch {
        // ignore corrupt values, fall back to default
      }
    }
    return out as Partial<AppSettings>
  }

  get(): AppSettings {
    return { ...this.cache }
  }

  set(patch: Partial<AppSettings>): AppSettings {
    const stmt = this.db.prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`
    )
    const tx = this.db.transaction((entries: [string, unknown][]) => {
      for (const [k, v] of entries) stmt.run(k, JSON.stringify(v))
    })
    tx(Object.entries(patch))
    this.cache = { ...this.cache, ...patch }
    return this.get()
  }
}
