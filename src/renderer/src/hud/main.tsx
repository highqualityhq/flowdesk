import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { PipelineEvent, PipelineStatus } from '../../../shared/types'

declare global {
  interface Window {
    flowdesk: {
      invoke(channel: string, ...args: unknown[]): Promise<unknown>
      on(channel: string, cb: (payload: unknown) => void): () => void
    }
  }
}

const LABELS: Record<PipelineStatus, string> = {
  idle: '',
  recording: 'Listening…',
  transcribing: 'Transcribing…',
  cleaning: 'Polishing…',
  injecting: 'Inserting…',
  done: 'Done',
  error: 'Error'
}

const COLORS: Record<PipelineStatus, string> = {
  idle: '#666',
  recording: '#ff453a',
  transcribing: '#0a84ff',
  cleaning: '#bf5af2',
  injecting: '#30d158',
  done: '#30d158',
  error: '#ff9f0a'
}

function Hud(): React.JSX.Element {
  const [event, setEvent] = useState<PipelineEvent>({ status: 'idle' })
  const [level, setLevel] = useState(0)

  useEffect(() => {
    return window.flowdesk.on('pipeline:event', (payload) => {
      const e = payload as PipelineEvent
      if (e.level !== undefined) {
        setLevel(e.level)
      } else {
        setEvent(e)
        if (e.status !== 'recording') setLevel(0)
      }
    })
  }, [])

  const { status, message } = event
  const color = COLORS[status]
  const bars = 24

  return (
    <div
      style={{
        height: 64,
        margin: 4,
        borderRadius: 14,
        background: 'rgba(28,28,30,0.92)',
        border: '1px solid rgba(255,255,255,0.12)',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '0 16px',
        fontFamily: '-apple-system, system-ui, sans-serif',
        color: '#f2f2f7'
      }}
    >
      <div
        style={{
          width: 10,
          height: 10,
          flexShrink: 0,
          borderRadius: '50%',
          background: color,
          boxShadow: `0 0 8px ${color}`,
          animation: status === 'recording' ? 'pulse 1.2s infinite' : 'none'
        }}
      />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600 }}>{LABELS[status]}</div>
        {message && (
          <div
            style={{
              fontSize: 11,
              opacity: 0.7,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}
          >
            {message}
          </div>
        )}
      </div>
      {status === 'recording' && (
        <div style={{ display: 'flex', gap: 2, alignItems: 'center', height: 28 }}>
          {Array.from({ length: bars }, (_, i) => {
            const h = 4 + Math.max(0, level * 24 * Math.sin((i / bars) * Math.PI))
            return (
              <div
                key={i}
                style={{
                  width: 3,
                  height: h,
                  borderRadius: 2,
                  background: '#ff453a',
                  opacity: 0.5 + level * 0.5,
                  transition: 'height 80ms linear'
                }}
              />
            )
          })}
        </div>
      )}
      <style>{`@keyframes pulse { 0%,100% { opacity: 1 } 50% { opacity: 0.4 } }`}</style>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<Hud />)
