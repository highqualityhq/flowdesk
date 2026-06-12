import { useEffect, useState } from 'react'
import { api } from '../api'
import type { Snippet } from '../../../../shared/types'

export function SnippetsPage(): React.JSX.Element {
  const [items, setItems] = useState<Snippet[]>([])
  const [name, setName] = useState('')
  const [trigger, setTrigger] = useState('')
  const [content, setContent] = useState('')

  const refresh = (): void => {
    void api.listSnippets().then(setItems)
  }
  useEffect(refresh, [])

  const add = (): void => {
    if (!name.trim() || !trigger.trim() || !content) return
    void api
      .saveSnippet({ name: name.trim(), trigger_phrase: trigger.trim(), content })
      .then(() => {
        setName('')
        setTrigger('')
        setContent('')
        refresh()
      })
  }

  return (
    <div>
      <h2>Snippet Library</h2>
      <p className="subtitle">
        Say the trigger phrase while dictating and the snippet is inserted verbatim. Supports{' '}
        <span className="mono">{'{{date}}'}</span>, <span className="mono">{'{{time}}'}</span> and{' '}
        <span className="mono">{'{{clipboard}}'}</span>.
      </p>

      <div className="card">
        <div className="row">
          <input
            type="text"
            placeholder="Name, e.g. Email signature"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            type="text"
            placeholder="Trigger phrase, e.g. insert my signature"
            value={trigger}
            onChange={(e) => setTrigger(e.target.value)}
          />
        </div>
        <textarea
          rows={4}
          placeholder="Snippet content…"
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn" onClick={add}>
            Add snippet
          </button>
        </div>
      </div>

      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Trigger phrase</th>
              <th>Content</th>
              <th>Enabled</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.id}>
                <td>{it.name}</td>
                <td className="mono">&ldquo;{it.trigger_phrase}&rdquo;</td>
                <td className="muted" style={{ whiteSpace: 'pre-wrap', maxWidth: 320 }}>
                  {it.content.length > 140 ? `${it.content.slice(0, 140)}…` : it.content}
                </td>
                <td>
                  <input
                    type="checkbox"
                    checked={!!it.enabled}
                    onChange={(e) =>
                      void api.saveSnippet({ ...it, enabled: e.target.checked ? 1 : 0 }).then(refresh)
                    }
                  />
                </td>
                <td>
                  <button
                    className="btn danger"
                    onClick={() => void api.deleteSnippet(it.id).then(refresh)}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {!items.length && (
              <tr>
                <td colSpan={5} className="muted">
                  No snippets yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
