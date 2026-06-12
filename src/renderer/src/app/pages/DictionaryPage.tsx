import { useEffect, useState } from 'react'
import { api } from '../api'
import type { DictionaryEntry } from '../../../../shared/types'

export function DictionaryPage(): React.JSX.Element {
  const [items, setItems] = useState<DictionaryEntry[]>([])
  const [phrase, setPhrase] = useState('')
  const [soundsLike, setSoundsLike] = useState('')

  const refresh = (): void => {
    void api.listDictionary().then(setItems)
  }
  useEffect(refresh, [])

  const add = (): void => {
    if (!phrase.trim()) return
    void api
      .saveDictionary({ phrase: phrase.trim(), sounds_like: soundsLike.trim() || null })
      .then(() => {
        setPhrase('')
        setSoundsLike('')
        refresh()
      })
  }

  return (
    <div>
      <h2>Personal Dictionary</h2>
      <p className="subtitle">
        Names, brands and jargon whisper should spell correctly. They bias the transcriber and are
        protected during AI cleanup.
      </p>

      <div className="card">
        <div className="row">
          <input
            type="text"
            placeholder="Exact spelling, e.g. Kubernetes, Anaïs, FlowDesk"
            value={phrase}
            onChange={(e) => setPhrase(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && add()}
          />
          <input
            type="text"
            placeholder="Sounds like (optional)"
            value={soundsLike}
            onChange={(e) => setSoundsLike(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && add()}
          />
          <button className="btn" onClick={add}>
            Add
          </button>
        </div>
      </div>

      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Phrase</th>
              <th>Sounds like</th>
              <th>Enabled</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.id}>
                <td>{it.phrase}</td>
                <td className="muted">{it.sounds_like ?? '—'}</td>
                <td>
                  <input
                    type="checkbox"
                    checked={!!it.enabled}
                    onChange={(e) =>
                      void api
                        .saveDictionary({ ...it, enabled: e.target.checked ? 1 : 0 })
                        .then(refresh)
                    }
                  />
                </td>
                <td>
                  <button
                    className="btn danger"
                    onClick={() => void api.deleteDictionary(it.id).then(refresh)}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {!items.length && (
              <tr>
                <td colSpan={4} className="muted">
                  No entries yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
