import type { AppProfile, Tone } from '../../shared/types'
import type { SettingsService } from './settings'

const FILLER_RE = /(?:^|\s)(?:um+|uh+|uhm+|erm+|er|mhm+)\b[,.]?/gi

/** Deterministic cleanup used when the LLM is unavailable or misses its deadline. */
export function ruleCleanup(text: string): string {
  let t = text.replace(FILLER_RE, ' ')
  t = t.replace(/\b(\w+),?(\s+\1\b)+/gi, '$1') // collapse immediate word repeats
  t = t.replace(/\s{2,}/g, ' ').replace(/\s+([,.!?;:])/g, '$1').trim()
  if (t && !/[.!?…"')\]]$/.test(t)) t += '.'
  return t
}

const TONE_HINTS: Record<Tone, string> = {
  default: '',
  formal: 'Style: professional and polished. Full sentences, no slang.',
  casual: 'Style: relaxed and conversational. Contractions are fine.',
  technical: 'Style: concise technical writing. Keep identifiers, commands and jargon exactly as spoken.'
}

function buildSystemPrompt(profile: AppProfile | undefined, dictionary: string[]): string {
  const parts = [
    'You clean up dictated speech into polished written text.',
    'Rules:',
    '- Remove filler words (um, uh, like, you know, I mean) and false starts or repeated words.',
    '- Fix punctuation, capitalization, and obvious grammar slips.',
    '- NEVER add new information. NEVER answer questions contained in the text. NEVER change the meaning.',
    '- Keep the language the speaker used.',
    '- Output ONLY the cleaned text. No quotes, no preamble, no explanations.'
  ]
  if (dictionary.length)
    parts.push(`- Preserve these exact spellings when they appear: ${dictionary.join(', ')}.`)
  if (profile) {
    const hint = TONE_HINTS[profile.tone]
    if (hint) parts.push(hint)
    if (profile.style_prompt?.trim()) parts.push(profile.style_prompt.trim())
  }
  return parts.join('\n')
}

const BAD_PREFIXES = [/^here(?:'s| is) the cleaned(?:-up)? text:?\s*/i, /^cleaned text:?\s*/i]

function sanitizeLlmOutput(out: string, raw: string): string | null {
  let t = out.trim()
  for (const re of BAD_PREFIXES) t = t.replace(re, '')
  // strip wrapping quotes / code fences
  t = t.replace(/^```[a-z]*\n?/, '').replace(/\n?```$/, '').trim()
  if (
    (t.startsWith('"') && t.endsWith('"') && !raw.trim().startsWith('"')) ||
    (t.startsWith('“') && t.endsWith('”'))
  ) {
    t = t.slice(1, -1).trim()
  }
  if (!t) return null
  // meaning guard: reject wild length deviations
  const ratio = t.length / Math.max(1, raw.length)
  if (ratio < 0.3 || ratio > 2.2) return null
  return t
}

export interface CleanupResult {
  text: string
  usedFallback: boolean
  llmMs: number
}

export class CleanupService {
  constructor(private settings: SettingsService) {}

  async status(): Promise<{ reachable: boolean; modelAvailable: boolean; availableModels: string[] }> {
    const s = this.settings.get()
    try {
      const res = await fetch(`${s.ollamaUrl}/api/tags`, { signal: AbortSignal.timeout(2000) })
      const json = (await res.json()) as { models?: { name: string }[] }
      const names = (json.models ?? []).map((m) => m.name)
      const modelAvailable = names.some(
        (n) => n === s.ollamaModel || n === `${s.ollamaModel}:latest`
      )
      return { reachable: true, modelAvailable, availableModels: names }
    } catch {
      return { reachable: false, modelAvailable: false, availableModels: [] }
    }
  }

  /** Load the model into memory so the first dictation isn't slow. */
  async warmup(): Promise<void> {
    const s = this.settings.get()
    try {
      await fetch(`${s.ollamaUrl}/api/generate`, {
        method: 'POST',
        body: JSON.stringify({
          model: s.ollamaModel,
          prompt: 'hi',
          stream: false,
          keep_alive: -1,
          options: { num_predict: 1 }
        }),
        signal: AbortSignal.timeout(120000)
      })
    } catch {
      // ollama not running or model missing — surfaced via status()
    }
  }

  async clean(
    raw: string,
    profile: AppProfile | undefined,
    dictionary: string[]
  ): Promise<CleanupResult> {
    const s = this.settings.get()
    const t0 = Date.now()
    const ac = new AbortController()
    const timer = setTimeout(() => ac.abort(), s.llmDeadlineMs)
    try {
      const res = await fetch(`${s.ollamaUrl}/api/chat`, {
        method: 'POST',
        signal: ac.signal,
        body: JSON.stringify({
          model: s.ollamaModel,
          stream: false,
          keep_alive: -1,
          think: false,
          options: {
            temperature: 0,
            num_predict: Math.max(96, Math.ceil(raw.length / 2))
          },
          messages: [
            { role: 'system', content: buildSystemPrompt(profile, dictionary) },
            { role: 'user', content: raw }
          ]
        })
      })
      if (!res.ok) throw new Error(`ollama HTTP ${res.status}`)
      const json = (await res.json()) as { message?: { content?: string } }
      const cleaned = sanitizeLlmOutput(json.message?.content ?? '', raw)
      if (cleaned === null) throw new Error('LLM output failed meaning guard')
      return { text: cleaned, usedFallback: false, llmMs: Date.now() - t0 }
    } catch {
      return { text: ruleCleanup(raw), usedFallback: true, llmMs: Date.now() - t0 }
    } finally {
      clearTimeout(timer)
    }
  }
}
