import { useEffect, useState } from 'react'
import { api } from '../api'
import type { HistoryEntry } from '../../../../shared/types'

export function HistoryPage(): React.JSX.Element {
  const [items, setItems] = useState<HistoryEntry[]>([])
  const [query, setQuery] = useState('')

  const refresh = (q = query): void => {
    void api.listHistory(q).then(setItems)
  }

  useEffect(() => {
    refresh('')
    const off = api.onPipeline((e) => {
      if (e.status === 'done') refresh()
    })
    return off
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div>
      <h2>History</h2>
      <p className="subtitle">
        Recent dictations with raw vs. final text and per-stage latency. Stored locally only.
      </p>

      <div className="card">
        <div className="row">
          <input
            type="text"
            placeholder="Search…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              refresh(e.target.value)
            }}
          />
          <button
            className="btn danger"
            onClick={() => {
              if (confirm('Delete all dictation history?')) void api.clearHistory().then(() => refresh())
            }}
          >
            Clear all
          </button>
        </div>
      </div>

      {items.map((h) => (
        <div className="card" key={h.id}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="muted">
              {h.created_at} · {h.app_name ?? 'unknown app'}
            </span>
            <span className="muted">
              🎤 {((h.audio_ms ?? 0) / 1000).toFixed(1)}s · ASR {h.asr_ms ?? '–'}ms · LLM{' '}
              {h.llm_ms ?? '–'}ms
              {h.used_fallback ? ' · ⚠ fallback' : ''}
            </span>
          </div>
          <div style={{ whiteSpace: 'pre-wrap' }}>{h.final_text}</div>
          {h.final_text !== h.raw_transcript && (
            <div className="muted" style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>
              raw: {h.raw_transcript}
            </div>
          )}
          <div className="row" style={{ marginTop: 8 }}>
            <button
              className="btn secondary"
              onClick={() => void navigator.clipboard.writeText(h.final_text)}
            >
              Copy
            </button>
          </div>
        </div>
      ))}
      {!items.length && (
        <p className="muted">No dictations yet. Hold the hotkey and speak into any app.</p>
      )}
    </div>
  )
}
