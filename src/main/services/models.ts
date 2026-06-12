import { createWriteStream, mkdirSync, existsSync, unlinkSync } from 'fs'
import { dirname } from 'path'
import { Readable, Transform } from 'stream'
import { pipeline } from 'stream/promises'
import type { DownloadProgress } from '../../shared/types'
import type { SettingsService } from './settings'

const WHISPER_MODEL_URLS: Record<string, string> = {
  'ggml-base.en.bin':
    'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin',
  'ggml-small.en.bin':
    'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.en.bin'
}

export class ModelService {
  constructor(
    private settings: SettingsService,
    private emit: (p: DownloadProgress) => void
  ) {}

  whisperModelExists(): boolean {
    return existsSync(this.settings.get().whisperModelPath)
  }

  /** Download the configured whisper model (one-time; everything else is offline). */
  async downloadWhisperModel(): Promise<void> {
    const dest = this.settings.get().whisperModelPath
    const name = dest.split(/[\\/]/).pop() ?? ''
    const url = WHISPER_MODEL_URLS[name]
    if (!url) throw new Error(`No known download URL for model file "${name}"`)
    mkdirSync(dirname(dest), { recursive: true })

    const res = await fetch(url)
    if (!res.ok || !res.body) throw new Error(`Download failed: HTTP ${res.status}`)
    const total = Number(res.headers.get('content-length') ?? 0)
    let received = 0
    const emit = this.emit

    const counter = new Transform({
      transform(chunk: Buffer, _enc, cb) {
        received += chunk.length
        emit({ id: 'whisper-model', received, total, done: false })
        cb(null, chunk)
      }
    })

    try {
      await pipeline(Readable.fromWeb(res.body as never), counter, createWriteStream(dest))
      emit({ id: 'whisper-model', received, total, done: true })
    } catch (e) {
      try {
        unlinkSync(dest)
      } catch {
        // partial file may not exist
      }
      emit({
        id: 'whisper-model',
        received,
        total,
        done: true,
        error: e instanceof Error ? e.message : String(e)
      })
      throw e
    }
  }

  /** Pull the cleanup model through Ollama's API, forwarding progress. */
  async pullOllamaModel(): Promise<void> {
    const s = this.settings.get()
    const res = await fetch(`${s.ollamaUrl}/api/pull`, {
      method: 'POST',
      body: JSON.stringify({ model: s.ollamaModel, stream: true })
    })
    if (!res.ok || !res.body) throw new Error(`Ollama pull failed: HTTP ${res.status}`)
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buf = ''
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buf += decoder.decode(value, { stream: true })
        const lines = buf.split('\n')
        buf = lines.pop() ?? ''
        for (const line of lines) {
          if (!line.trim()) continue
          let j: { total?: number; completed?: number; error?: string }
          try {
            j = JSON.parse(line)
          } catch {
            continue
          }
          if (j.error) throw new Error(j.error)
          this.emit({
            id: 'ollama-model',
            received: j.completed ?? 0,
            total: j.total ?? 0,
            done: false
          })
        }
      }
      this.emit({ id: 'ollama-model', received: 1, total: 1, done: true })
    } catch (e) {
      this.emit({
        id: 'ollama-model',
        received: 0,
        total: 0,
        done: true,
        error: e instanceof Error ? e.message : String(e)
      })
      throw e
    }
  }
}
