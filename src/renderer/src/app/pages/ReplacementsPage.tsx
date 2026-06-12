import { useEffect, useState } from 'react'
import { api } from '../api'
import type { Replacement } from '../../../../shared/types'

export function ReplacementsPage(): React.JSX.Element {
  const [items, setItems] = useState<Replacement[]>([])
  const [match, setMatch] = useState('')
  const [replaceWith, setReplaceWith] = useState('')
  const [isRegex, setIsRegex] = useState(false)
  const [stage, setStage] = useState<'pre' | 'post'>('post')

  const refresh = (): void => {
    void api.listReplacements().then(setItems)
  }
  useEffect(refresh, [])

  const add = (): void => {
    if (!match.trim()) return
    void api
      .saveReplacement({
        match: match.trim(),
        replace_with: replaceWith,
        is_regex: isRegex ? 1 : 0,
        stage
      })
      .then(() => {
        setMatch('')
        setReplaceWith('')
        refresh()
      })
  }

  return (
    <div>
      <h2>Custom Replacements</h2>
      <p className="subtitle">
        Deterministic substitutions. <b>Pre</b> runs on the raw transcript before AI cleanup (e.g.
        “at sign” → “@”); <b>post</b> runs on the final text (e.g. branding, abbreviations).
      </p>

      <div className="card">
        <div className="row">
          <input
            type="text"
            placeholder="Match, e.g. flow desk"
            value={match}
            onChange={(e) => setMatch(e.target.value)}
          />
          <span className="muted">→</span>
          <input
            type="text"
            placeholder="Replace with, e.g. FlowDesk"
            value={replaceWith}
            onChange={(e) => setReplaceWith(e.target.value)}
          />
          <select value={stage} onChange={(e) => setStage(e.target.value as 'pre' | 'post')}>
            <option value="pre">pre</option>
            <option value="post">post</option>
          </select>
          <label style={{ minWidth: 0 }}>
            <input type="checkbox" checked={isRegex} onChange={(e) => setIsRegex(e.target.checked)} />{' '}
            regex
          </label>
          <button className="btn" onClick={add}>
            Add
          </button>
        </div>
      </div>

      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Match</th>
              <th>Replace with</th>
              <th>Stage</th>
              <th>Regex</th>
              <th>Enabled</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.id}>
                <td className="mono">{it.match}</td>
                <td className="mono">{it.replace_with}</td>
                <td>
                  <span className="pill">{it.stage}</span>
                </td>
                <td>{it.is_regex ? 'yes' : 'no'}</td>
                <td>
                  <input
                    type="checkbox"
                    checked={!!it.enabled}
                    onChange={(e) =>
                      void api
                        .saveReplacement({ ...it, enabled: e.target.checked ? 1 : 0 })
                        .then(refresh)
                    }
                  />
                </td>
                <td>
                  <button
                    className="btn danger"
                    onClick={() => void api.deleteReplacement(it.id).then(refresh)}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {!items.length && (
              <tr>
                <td colSpan={6} className="muted">
                  No replacements yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
