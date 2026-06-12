import type { Database } from 'better-sqlite3'
import type {
  AppProfile,
  DictionaryEntry,
  HistoryEntry,
  Replacement,
  Snippet
} from '../../shared/types'

export class Repos {
  constructor(private db: Database) {}

  // ---- dictionary ----
  listDictionary(): DictionaryEntry[] {
    return this.db
      .prepare('SELECT * FROM dictionary_entries ORDER BY phrase COLLATE NOCASE')
      .all() as DictionaryEntry[]
  }

  saveDictionary(e: Partial<DictionaryEntry>): void {
    if (e.id) {
      this.db
        .prepare(
          'UPDATE dictionary_entries SET phrase=?, sounds_like=?, weight=?, enabled=? WHERE id=?'
        )
        .run(e.phrase, e.sounds_like ?? null, e.weight ?? 1, e.enabled ?? 1, e.id)
    } else {
      this.db
        .prepare(
          'INSERT INTO dictionary_entries (phrase, sounds_like, weight, enabled) VALUES (?,?,?,?)'
        )
        .run(e.phrase, e.sounds_like ?? null, e.weight ?? 1, e.enabled ?? 1)
    }
  }

  deleteDictionary(id: number): void {
    this.db.prepare('DELETE FROM dictionary_entries WHERE id=?').run(id)
  }

  enabledDictionaryPhrases(): string[] {
    return (
      this.db
        .prepare('SELECT phrase FROM dictionary_entries WHERE enabled=1 ORDER BY weight DESC')
        .all() as { phrase: string }[]
    ).map((r) => r.phrase)
  }

  // ---- replacements ----
  listReplacements(): Replacement[] {
    return this.db
      .prepare('SELECT * FROM replacements ORDER BY stage, sort_order, id')
      .all() as Replacement[]
  }

  saveReplacement(r: Partial<Replacement>): void {
    if (r.id) {
      this.db
        .prepare(
          `UPDATE replacements SET match=?, replace_with=?, is_regex=?, case_sensitive=?,
           stage=?, sort_order=?, enabled=? WHERE id=?`
        )
        .run(
          r.match,
          r.replace_with,
          r.is_regex ?? 0,
          r.case_sensitive ?? 0,
          r.stage ?? 'post',
          r.sort_order ?? 0,
          r.enabled ?? 1,
          r.id
        )
    } else {
      this.db
        .prepare(
          `INSERT INTO replacements (match, replace_with, is_regex, case_sensitive, stage, sort_order, enabled)
           VALUES (?,?,?,?,?,?,?)`
        )
        .run(
          r.match,
          r.replace_with,
          r.is_regex ?? 0,
          r.case_sensitive ?? 0,
          r.stage ?? 'post',
          r.sort_order ?? 0,
          r.enabled ?? 1
        )
    }
  }

  deleteReplacement(id: number): void {
    this.db.prepare('DELETE FROM replacements WHERE id=?').run(id)
  }

  enabledReplacements(stage: 'pre' | 'post'): Replacement[] {
    return this.db
      .prepare('SELECT * FROM replacements WHERE enabled=1 AND stage=? ORDER BY sort_order, id')
      .all(stage) as Replacement[]
  }

  // ---- snippets ----
  listSnippets(): Snippet[] {
    return this.db.prepare('SELECT * FROM snippets ORDER BY name COLLATE NOCASE').all() as Snippet[]
  }

  saveSnippet(s: Partial<Snippet>): void {
    if (s.id) {
      this.db
        .prepare(
          `UPDATE snippets SET name=?, trigger_phrase=?, content=?, enabled=?,
           updated_at=datetime('now') WHERE id=?`
        )
        .run(s.name, s.trigger_phrase, s.content, s.enabled ?? 1, s.id)
    } else {
      this.db
        .prepare('INSERT INTO snippets (name, trigger_phrase, content, enabled) VALUES (?,?,?,?)')
        .run(s.name, s.trigger_phrase, s.content, s.enabled ?? 1)
    }
  }

  deleteSnippet(id: number): void {
    this.db.prepare('DELETE FROM snippets WHERE id=?').run(id)
  }

  enabledSnippets(): Snippet[] {
    return this.db.prepare('SELECT * FROM snippets WHERE enabled=1').all() as Snippet[]
  }

  // ---- app profiles ----
  listProfiles(): AppProfile[] {
    return this.db
      .prepare("SELECT * FROM app_profiles ORDER BY (app_id='*') DESC, app_name COLLATE NOCASE")
      .all() as AppProfile[]
  }

  saveProfile(p: Partial<AppProfile>): void {
    if (p.id) {
      this.db
        .prepare(
          `UPDATE app_profiles SET app_id=?, app_name=?, style_prompt=?, tone=?,
           cleanup_level=?, injection_mode=?, enabled=? WHERE id=?`
        )
        .run(
          p.app_id,
          p.app_name ?? null,
          p.style_prompt ?? null,
          p.tone ?? 'default',
          p.cleanup_level ?? 'full',
          p.injection_mode ?? 'paste',
          p.enabled ?? 1,
          p.id
        )
    } else {
      this.db
        .prepare(
          `INSERT INTO app_profiles (app_id, app_name, style_prompt, tone, cleanup_level, injection_mode, enabled)
           VALUES (?,?,?,?,?,?,?)`
        )
        .run(
          p.app_id,
          p.app_name ?? null,
          p.style_prompt ?? null,
          p.tone ?? 'default',
          p.cleanup_level ?? 'full',
          p.injection_mode ?? 'paste',
          p.enabled ?? 1
        )
    }
  }

  deleteProfile(id: number): void {
    // never delete the default profile
    this.db.prepare("DELETE FROM app_profiles WHERE id=? AND app_id!='*'").run(id)
  }

  profileForApp(appId: string | null | undefined): AppProfile | undefined {
    if (appId) {
      const exact = this.db
        .prepare('SELECT * FROM app_profiles WHERE app_id=? AND enabled=1')
        .get(appId) as AppProfile | undefined
      if (exact) return exact
    }
    return this.db.prepare("SELECT * FROM app_profiles WHERE app_id='*'").get() as
      | AppProfile
      | undefined
  }

  // ---- history ----
  insertHistory(h: Omit<HistoryEntry, 'id' | 'created_at'>): void {
    this.db
      .prepare(
        `INSERT INTO history (raw_transcript, final_text, app_id, app_name, audio_ms, asr_ms, llm_ms, total_ms, used_fallback)
         VALUES (?,?,?,?,?,?,?,?,?)`
      )
      .run(
        h.raw_transcript,
        h.final_text,
        h.app_id,
        h.app_name,
        h.audio_ms,
        h.asr_ms,
        h.llm_ms,
        h.total_ms,
        h.used_fallback
      )
  }

  listHistory(query: string, limit = 200): HistoryEntry[] {
    if (query.trim()) {
      return this.db
        .prepare(
          `SELECT * FROM history WHERE raw_transcript LIKE ? OR final_text LIKE ?
           ORDER BY id DESC LIMIT ?`
        )
        .all(`%${query}%`, `%${query}%`, limit) as HistoryEntry[]
    }
    return this.db
      .prepare('SELECT * FROM history ORDER BY id DESC LIMIT ?')
      .all(limit) as HistoryEntry[]
  }

  clearHistory(): void {
    this.db.prepare('DELETE FROM history').run()
  }

  pruneHistory(retentionDays: number): void {
    if (retentionDays > 0) {
      this.db
        .prepare("DELETE FROM history WHERE created_at < datetime('now', ?)")
        .run(`-${retentionDays} days`)
    }
  }

  recentAppIds(): { app_id: string; app_name: string | null }[] {
    return this.db
      .prepare(
        `SELECT app_id, app_name, MAX(id) m FROM history
         WHERE app_id IS NOT NULL GROUP BY app_id ORDER BY m DESC LIMIT 20`
      )
      .all() as { app_id: string; app_name: string | null }[]
  }
}
