import type { PipelineEvent, PipelineStatus } from '../../shared/types'
import type { Repos } from '../db/repos'
import type { SettingsService } from './settings'
import type { AudioService } from './audio'
import { AsrService, normalizeTranscript } from './asr'
import { CleanupService, ruleCleanup } from './cleanup'
import { applyReplacements, matchSnippet } from './rules'
import { frontmostApp, type AppContext } from './context'
import { injectText } from './inject'
import { encodeWav, trimTrailingSilence } from './wav'

export class DictationPipeline {
  private status: PipelineStatus = 'idle'
  private ctxPromise: Promise<AppContext> | null = null
  private t0 = 0
  private idleTimer: NodeJS.Timeout | null = null

  constructor(
    private settings: SettingsService,
    private repos: Repos,
    private audio: AudioService,
    private asr: AsrService,
    private cleanup: CleanupService,
    private emit: (e: PipelineEvent) => void
  ) {
    this.audio.onLevel((level) => {
      if (this.status === 'recording') this.emit({ status: 'recording', level })
    })
  }

  getStatus(): PipelineStatus {
    return this.status
  }

  private setStatus(status: PipelineStatus, message?: string): void {
    this.status = status
    this.emit({ status, message })
    if (this.idleTimer) {
      clearTimeout(this.idleTimer)
      this.idleTimer = null
    }
    // flash terminal states briefly, then settle back to idle
    if (status === 'done' || status === 'error') {
      this.idleTimer = setTimeout(() => this.setStatus('idle'), status === 'done' ? 1200 : 2500)
    }
  }

  onHotkeyDown(): void {
    if (this.status !== 'idle' && this.status !== 'done' && this.status !== 'error') return
    this.t0 = Date.now()
    this.setStatus('recording')
    this.ctxPromise = frontmostApp().catch(() => ({ appId: null, appName: null }))
    this.audio.start()
    // warm the ASR server in parallel with the user speaking
    this.asr.ensureRunning().catch(() => {
      /* surfaced when transcription is attempted */
    })
  }

  async onHotkeyUp(): Promise<void> {
    if (this.status !== 'recording') return
    const s = this.settings.get()
    const heldMs = Date.now() - this.t0

    const pcm = await this.audio.stop()
    if (heldMs < s.minHoldMs || pcm.length < 16000 * 0.3) {
      this.setStatus('idle')
      return
    }

    try {
      this.setStatus('transcribing')
      const trimmed = trimTrailingSilence(pcm)
      const audioMs = Math.round(trimmed.length / 16)
      const dictionary = this.repos.enabledDictionaryPhrases()

      const tAsr = Date.now()
      const rawText = await this.asr.transcribe(
        encodeWav(trimmed),
        dictionary.length ? dictionary.join(', ') : undefined
      )
      const asrMs = Date.now() - tAsr

      const raw = normalizeTranscript(rawText)
      if (!raw) {
        this.setStatus('error', 'No speech detected')
        return
      }

      const ctx = (await this.ctxPromise) ?? { appId: null, appName: null }
      const profile = this.repos.profileForApp(ctx.appId)

      let finalText: string
      let usedFallback = 0
      let llmMs = 0

      const snippet = matchSnippet(this.repos, raw)
      if (snippet) {
        finalText = snippet.text
      } else {
        let text = applyReplacements(this.repos, raw, 'pre')
        const level = profile?.cleanup_level ?? 'full'
        if (level === 'full' && s.cleanupEnabled) {
          this.setStatus('cleaning')
          const result = await this.cleanup.clean(text, profile, dictionary)
          finalText = result.text
          usedFallback = result.usedFallback ? 1 : 0
          llmMs = result.llmMs
        } else if (level === 'light') {
          finalText = ruleCleanup(text)
        } else {
          finalText = text
        }
        finalText = applyReplacements(this.repos, finalText, 'post').trim()
      }

      if (!finalText) {
        this.setStatus('error', 'Nothing to insert')
        return
      }

      this.setStatus('injecting')
      await injectText(finalText, profile?.injection_mode ?? 'paste')

      if (s.historyRetentionDays !== 0) {
        this.repos.insertHistory({
          raw_transcript: raw,
          final_text: finalText,
          app_id: ctx.appId,
          app_name: ctx.appName,
          audio_ms: audioMs,
          asr_ms: asrMs,
          llm_ms: llmMs,
          total_ms: Date.now() - tAsr,
          used_fallback: usedFallback
        })
        this.repos.pruneHistory(s.historyRetentionDays)
      }

      this.setStatus('done', snippet ? `Snippet: ${snippet.snippet.name}` : undefined)
    } catch (e) {
      this.setStatus('error', e instanceof Error ? e.message : String(e))
    }
  }

  cancel(): void {
    if (this.status !== 'recording') return
    this.audio.cancel()
    this.setStatus('idle')
  }
}
