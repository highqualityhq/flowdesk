import { spawn, type ChildProcess } from 'child_process'
import { execFileSync } from 'child_process'
import { app } from 'electron'
import { existsSync } from 'fs'
import { join } from 'path'
import type { SettingsService } from './settings'

function bundledBinaryPath(): string {
  const platformDir = `${process.platform}-${process.arch}`
  const exe = process.platform === 'win32' ? 'whisper-server.exe' : 'whisper-server'
  const base = app.isPackaged
    ? join(process.resourcesPath, 'bin')
    : join(app.getAppPath(), 'resources', 'bin')
  return join(base, platformDir, exe)
}

export class AsrService {
  private proc: ChildProcess | null = null
  private ready = false
  private starting: Promise<void> | null = null

  constructor(private settings: SettingsService) {}

  resolveBinary(): string | null {
    const s = this.settings.get()
    if (s.whisperServerPath && existsSync(s.whisperServerPath)) return s.whisperServerPath
    const bundled = bundledBinaryPath()
    if (existsSync(bundled)) return bundled
    try {
      const found = execFileSync(process.platform === 'win32' ? 'where' : 'which', [
        'whisper-server'
      ])
        .toString()
        .trim()
        .split('\n')[0]
      if (found && existsSync(found)) return found
    } catch {
      // not on PATH
    }
    return null
  }

  isRunning(): boolean {
    return this.ready
  }

  async ensureRunning(): Promise<void> {
    if (this.ready) return
    if (this.starting) return this.starting
    this.starting = this.startServer().finally(() => {
      this.starting = null
    })
    return this.starting
  }

  private async startServer(): Promise<void> {
    const s = this.settings.get()
    const binary = this.resolveBinary()
    if (!binary) throw new Error('whisper-server binary not found')
    if (!existsSync(s.whisperModelPath))
      throw new Error(`Whisper model not found at ${s.whisperModelPath}`)

    this.proc = spawn(
      binary,
      [
        '-m', s.whisperModelPath,
        '--host', '127.0.0.1',
        '--port', String(s.whisperPort),
        '-t', '4'
      ],
      { stdio: 'ignore' }
    )
    this.proc.on('exit', () => {
      this.ready = false
      this.proc = null
    })

    // poll until the HTTP server answers (model load can take a few seconds)
    const deadline = Date.now() + 30000
    while (Date.now() < deadline) {
      if (!this.proc) throw new Error('whisper-server exited during startup')
      try {
        const res = await fetch(`http://127.0.0.1:${s.whisperPort}/`, {
          signal: AbortSignal.timeout(1000)
        })
        if (res.status < 500) {
          this.ready = true
          return
        }
      } catch {
        // not up yet
      }
      await new Promise((r) => setTimeout(r, 250))
    }
    this.stop()
    throw new Error('whisper-server did not become ready within 30s')
  }

  async transcribe(wav: Buffer, prompt?: string): Promise<string> {
    await this.ensureRunning()
    const s = this.settings.get()
    const form = new FormData()
    form.append('file', new Blob([new Uint8Array(wav)], { type: 'audio/wav' }), 'audio.wav')
    form.append('response_format', 'json')
    form.append('temperature', '0')
    if (prompt) form.append('prompt', prompt.slice(0, 800))
    const res = await fetch(`http://127.0.0.1:${s.whisperPort}/inference`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(60000)
    })
    if (!res.ok) throw new Error(`whisper-server inference failed: HTTP ${res.status}`)
    const json = (await res.json()) as { text?: string }
    return (json.text ?? '').trim()
  }

  stop(): void {
    this.ready = false
    if (this.proc) {
      this.proc.kill()
      this.proc = null
    }
  }
}

/** Strip whisper non-speech annotations like [BLANK_AUDIO], (wind blowing), ♪ */
export function normalizeTranscript(text: string): string {
  return text
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/♪/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
}
