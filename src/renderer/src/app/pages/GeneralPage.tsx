import { useEffect, useState } from 'react'
import { api } from '../api'
import type { AppSettings, DownloadProgress, ServiceStatus } from '../../../../shared/types'

function StatusDot({ ok, warn }: { ok: boolean; warn?: boolean }): React.JSX.Element {
  return <span className={`dot ${ok ? 'ok' : warn ? 'warn' : 'bad'}`} />
}

function fmtBytes(n: number): string {
  if (n > 1e9) return `${(n / 1e9).toFixed(1)} GB`
  if (n > 1e6) return `${(n / 1e6).toFixed(0)} MB`
  return `${(n / 1e3).toFixed(0)} KB`
}

export function GeneralPage(): React.JSX.Element {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [status, setStatus] = useState<ServiceStatus | null>(null)
  const [progress, setProgress] = useState<Record<string, DownloadProgress>>({})
  const [busy, setBusy] = useState<string | null>(null)

  const refresh = (): void => {
    void api.getStatus().then(setStatus)
  }

  useEffect(() => {
    void api.getSettings().then(setSettings)
    refresh()
    const t = setInterval(refresh, 5000)
    const off = api.onProgress((p) => {
      setProgress((prev) => ({ ...prev, [p.id]: p }))
      if (p.done) refresh()
    })
    return () => {
      clearInterval(t)
      off()
    }
  }, [])

  const update = (patch: Partial<AppSettings>): void => {
    void api.setSettings(patch).then((s) => {
      setSettings(s)
      refresh()
    })
  }

  if (!settings || !status) return <p className="muted">Loading…</p>

  const wm = progress['whisper-model']
  const om = progress['ollama-model']

  return (
    <div>
      <h2>Setup &amp; General</h2>
      <p className="subtitle">
        Hold <b>{settings.hotkey}</b> anywhere, speak, release — text appears in the focused app.
        Press Esc while holding to cancel.
      </p>

      <div className="card">
        <h3>System checklist</h3>
        <div className="row">
          <StatusDot ok={status.permissions.microphone === 'granted'} />
          <span style={{ flex: 1 }}>
            Microphone access <span className="muted">({status.permissions.microphone})</span>
          </span>
          {status.permissions.microphone !== 'granted' && (
            <button
              className="btn"
              onClick={() => void api.requestMic().then(refresh)}
            >
              Request
            </button>
          )}
        </div>
        <div className="row">
          <StatusDot ok={status.permissions.accessibility} />
          <span style={{ flex: 1 }}>
            Accessibility (needed for the global hotkey and pasting)
          </span>
          {!status.permissions.accessibility && (
            <button
              className="btn"
              onClick={() => void api.requestAccessibility().then(refresh)}
            >
              Open System Settings
            </button>
          )}
        </div>
        <div className="row">
          <StatusDot ok={status.hotkeyActive} warn={!status.hotkeyActive} />
          <span style={{ flex: 1 }}>
            Global hotkey hook{' '}
            {status.hotkeyActive ? (
              'active'
            ) : (
              <span className="muted">
                waiting for Accessibility permission — retries automatically every 5s
              </span>
            )}
          </span>
        </div>
        <div className="row">
          <StatusDot ok={status.whisper.binaryFound} />
          <span style={{ flex: 1 }}>
            whisper-server binary{' '}
            <span className="muted mono">{status.whisper.binary ?? 'not found'}</span>
          </span>
        </div>
        <div className="row">
          <StatusDot ok={status.whisper.modelFound} />
          <span style={{ flex: 1 }}>
            Whisper model{' '}
            <span className="muted mono">{status.whisper.modelPath}</span>
          </span>
          {!status.whisper.modelFound && (
            <button
              className="btn"
              disabled={busy === 'wm'}
              onClick={() => {
                setBusy('wm')
                void api.downloadWhisper().finally(() => setBusy(null))
              }}
            >
              Download (~142 MB)
            </button>
          )}
        </div>
        {wm && !wm.done && (
          <div className="row">
            <div className="progress">
              <div style={{ width: `${wm.total ? (wm.received / wm.total) * 100 : 0}%` }} />
            </div>
            <span className="muted">
              {fmtBytes(wm.received)} / {fmtBytes(wm.total)}
            </span>
          </div>
        )}
        <div className="row">
          <StatusDot ok={status.ollama.reachable} />
          <span style={{ flex: 1 }}>
            Ollama {status.ollama.reachable ? 'running' : 'not reachable — install/start Ollama'}
          </span>
        </div>
        <div className="row">
          <StatusDot
            ok={status.ollama.modelAvailable}
            warn={status.ollama.reachable && !status.ollama.modelAvailable}
          />
          <span style={{ flex: 1 }}>
            Cleanup model <span className="mono">{status.ollama.model}</span>
          </span>
          {status.ollama.reachable && !status.ollama.modelAvailable && (
            <button
              className="btn"
              disabled={busy === 'om'}
              onClick={() => {
                setBusy('om')
                void api.pullOllama().finally(() => setBusy(null))
              }}
            >
              Pull model
            </button>
          )}
        </div>
        {om && !om.done && (
          <div className="row">
            <div className="progress">
              <div style={{ width: `${om.total ? (om.received / om.total) * 100 : 0}%` }} />
            </div>
            <span className="muted">
              {fmtBytes(om.received)} / {fmtBytes(om.total)}
            </span>
          </div>
        )}
      </div>

      <div className="card">
        <h3>Dictation</h3>
        <div className="row">
          <label>Push-to-talk hotkey</label>
          <select
            value={settings.hotkey}
            onChange={(e) => update({ hotkey: e.target.value as AppSettings['hotkey'] })}
          >
            <option value="RightAlt">Right Option / Alt</option>
            <option value="RightCmd">Right Command (Mac)</option>
            <option value="RightCtrl">Right Control</option>
            <option value="F8">F8</option>
          </select>
        </div>
        <div className="row">
          <label>AI cleanup (Ollama)</label>
          <input
            type="checkbox"
            checked={settings.cleanupEnabled}
            onChange={(e) => update({ cleanupEnabled: e.target.checked })}
          />
          <span className="muted">Off = raw whisper transcript (still punctuated)</span>
        </div>
        <div className="row">
          <label>Cleanup model</label>
          <select
            value={settings.ollamaModel}
            onChange={(e) => update({ ollamaModel: e.target.value })}
          >
            {[
              settings.ollamaModel,
              ...status.ollama.availableModels.filter((m) => m !== settings.ollamaModel)
            ].map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <span className="muted">smaller = faster; 3B-class recommended</span>
        </div>
        <div className="row">
          <label>Cleanup deadline (ms)</label>
          <input
            type="number"
            value={settings.llmDeadlineMs}
            min={300}
            max={10000}
            onChange={(e) => update({ llmDeadlineMs: Number(e.target.value) })}
          />
          <span className="muted">past this, the raw transcript is used instead</span>
        </div>
        <div className="row">
          <label>Keep microphone warm</label>
          <input
            type="checkbox"
            checked={settings.keepMicOpen}
            onChange={(e) => update({ keepMicOpen: e.target.checked })}
          />
          <span className="muted">instant start, never clips the first word</span>
        </div>
        <div className="row">
          <label>History retention</label>
          <select
            value={settings.historyRetentionDays}
            onChange={(e) => update({ historyRetentionDays: Number(e.target.value) })}
          >
            <option value={0}>Don&apos;t store history</option>
            <option value={7}>7 days</option>
            <option value={30}>30 days</option>
            <option value={-1}>Forever</option>
          </select>
        </div>
      </div>

      <div className="card">
        <h3>Advanced</h3>
        <div className="row">
          <label>whisper-server path</label>
          <input
            type="text"
            placeholder="auto-detect"
            defaultValue={settings.whisperServerPath}
            onBlur={(e) => update({ whisperServerPath: e.target.value.trim() })}
          />
        </div>
        <div className="row">
          <label>Whisper model path</label>
          <input
            type="text"
            defaultValue={settings.whisperModelPath}
            onBlur={(e) => update({ whisperModelPath: e.target.value.trim() })}
          />
        </div>
        <div className="row">
          <label>Ollama URL</label>
          <input
            type="text"
            defaultValue={settings.ollamaUrl}
            onBlur={(e) => update({ ollamaUrl: e.target.value.trim() })}
          />
        </div>
      </div>
    </div>
  )
}
