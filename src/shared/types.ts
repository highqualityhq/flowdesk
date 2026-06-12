export type PipelineStatus =
  | 'idle'
  | 'recording'
  | 'transcribing'
  | 'cleaning'
  | 'injecting'
  | 'done'
  | 'error'

export interface PipelineEvent {
  status: PipelineStatus
  message?: string
  /** 0..1 mic level, present while recording */
  level?: number
}

export type HotkeyName = 'RightAlt' | 'RightCtrl' | 'RightCmd' | 'F8'

export interface AppSettings {
  hotkey: HotkeyName
  whisperServerPath: string // '' = auto-detect (bundled, then PATH)
  whisperModelPath: string
  whisperPort: number
  ollamaUrl: string
  ollamaModel: string
  llmDeadlineMs: number
  cleanupEnabled: boolean
  keepMicOpen: boolean
  minHoldMs: number
  historyRetentionDays: number // 0 = don't store, -1 = forever
}

export interface DictionaryEntry {
  id: number
  phrase: string
  sounds_like: string | null
  weight: number
  enabled: number
}

export interface Replacement {
  id: number
  match: string
  replace_with: string
  is_regex: number
  case_sensitive: number
  stage: 'pre' | 'post'
  sort_order: number
  enabled: number
}

export interface Snippet {
  id: number
  name: string
  trigger_phrase: string
  content: string
  enabled: number
}

export type CleanupLevel = 'off' | 'light' | 'full'
export type InjectionMode = 'paste' | 'type'
export type Tone = 'default' | 'formal' | 'casual' | 'technical'

export interface AppProfile {
  id: number
  app_id: string
  app_name: string | null
  style_prompt: string | null
  tone: Tone
  cleanup_level: CleanupLevel
  injection_mode: InjectionMode
  enabled: number
}

export interface HistoryEntry {
  id: number
  raw_transcript: string
  final_text: string
  app_id: string | null
  app_name: string | null
  audio_ms: number | null
  asr_ms: number | null
  llm_ms: number | null
  total_ms: number | null
  used_fallback: number
  created_at: string
}

export interface ServiceStatus {
  whisper: {
    binary: string | null
    binaryFound: boolean
    modelPath: string
    modelFound: boolean
    serverRunning: boolean
  }
  ollama: {
    reachable: boolean
    model: string
    modelAvailable: boolean
    availableModels: string[]
  }
  permissions: {
    microphone: string // 'granted' | 'denied' | 'not-determined' | 'unknown'
    accessibility: boolean
  }
  hotkeyActive: boolean
  dictationEnabled: boolean
}

export interface DownloadProgress {
  id: string
  received: number
  total: number
  done: boolean
  error?: string
}
