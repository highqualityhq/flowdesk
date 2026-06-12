import { useEffect, useState } from 'react'
import { api } from '../api'
import type { AppProfile } from '../../../../shared/types'

export function AppStylesPage(): React.JSX.Element {
  const [items, setItems] = useState<AppProfile[]>([])
  const [recent, setRecent] = useState<{ app_id: string; app_name: string | null }[]>([])
  const [appId, setAppId] = useState('')
  const [appName, setAppName] = useState('')
  const [stylePrompt, setStylePrompt] = useState('')

  const refresh = (): void => {
    void api.listProfiles().then(setItems)
    void api.recentApps().then(setRecent)
  }
  useEffect(refresh, [])

  const add = (): void => {
    if (!appId.trim()) return
    void api
      .saveProfile({
        app_id: appId.trim(),
        app_name: appName.trim() || null,
        style_prompt: stylePrompt.trim() || null
      })
      .then(() => {
        setAppId('')
        setAppName('')
        setStylePrompt('')
        refresh()
      })
  }

  const save = (p: AppProfile, patch: Partial<AppProfile>): void => {
    void api.saveProfile({ ...p, ...patch }).then(refresh)
  }

  return (
    <div>
      <h2>App-specific Writing Styles</h2>
      <p className="subtitle">
        Per-application tone and cleanup behavior, matched by macOS bundle ID or Windows exe name.
        The <b>*</b> profile is the default for everything else.
      </p>

      <div className="card">
        <div className="row">
          <input
            type="text"
            placeholder="App ID, e.g. com.tinyspeck.slackmacgap"
            value={appId}
            onChange={(e) => setAppId(e.target.value)}
            list="recent-apps"
          />
          <datalist id="recent-apps">
            {recent.map((r) => (
              <option key={r.app_id} value={r.app_id}>
                {r.app_name ?? r.app_id}
              </option>
            ))}
          </datalist>
          <input
            type="text"
            placeholder="Display name (optional)"
            value={appName}
            onChange={(e) => setAppName(e.target.value)}
          />
        </div>
        <textarea
          rows={2}
          placeholder="Extra style instructions, e.g. “Slack message: short, friendly, emoji ok.”"
          value={stylePrompt}
          onChange={(e) => setStylePrompt(e.target.value)}
        />
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn" onClick={add}>
            Add profile
          </button>
          {recent.length > 0 && (
            <span className="muted">Recently dictated-into apps appear as suggestions.</span>
          )}
        </div>
      </div>

      <div className="card">
        <table>
          <thead>
            <tr>
              <th>App</th>
              <th>Tone</th>
              <th>Cleanup</th>
              <th>Insert via</th>
              <th>Style prompt</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((p) => (
              <tr key={p.id}>
                <td>
                  <div>{p.app_name ?? p.app_id}</div>
                  <div className="muted mono">{p.app_id}</div>
                </td>
                <td>
                  <select value={p.tone} onChange={(e) => save(p, { tone: e.target.value as AppProfile['tone'] })}>
                    <option value="default">default</option>
                    <option value="formal">formal</option>
                    <option value="casual">casual</option>
                    <option value="technical">technical</option>
                  </select>
                </td>
                <td>
                  <select
                    value={p.cleanup_level}
                    onChange={(e) =>
                      save(p, { cleanup_level: e.target.value as AppProfile['cleanup_level'] })
                    }
                  >
                    <option value="full">full (AI)</option>
                    <option value="light">light (rules)</option>
                    <option value="off">off (raw)</option>
                  </select>
                </td>
                <td>
                  <select
                    value={p.injection_mode}
                    onChange={(e) =>
                      save(p, { injection_mode: e.target.value as AppProfile['injection_mode'] })
                    }
                  >
                    <option value="paste">paste</option>
                    <option value="type">type</option>
                  </select>
                </td>
                <td style={{ maxWidth: 260 }}>
                  <input
                    type="text"
                    defaultValue={p.style_prompt ?? ''}
                    placeholder="—"
                    onBlur={(e) => save(p, { style_prompt: e.target.value.trim() || null })}
                  />
                </td>
                <td>
                  {p.app_id !== '*' && (
                    <button
                      className="btn danger"
                      onClick={() => void api.deleteProfile(p.id).then(refresh)}
                    >
                      Delete
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
