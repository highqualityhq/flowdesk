import type {
  AppProfile,
  AppSettings,
  DictionaryEntry,
  DownloadProgress,
  HistoryEntry,
  PipelineEvent,
  Replacement,
  ServiceStatus,
  Snippet
} from '../../../shared/types'

declare global {
  interface Window {
    flowdesk: {
      invoke(channel: string, ...args: unknown[]): Promise<unknown>
      on(channel: string, cb: (payload: unknown) => void): () => void
    }
  }
}

const inv = <T,>(channel: string, ...args: unknown[]): Promise<T> =>
  window.flowdesk.invoke(channel, ...args) as Promise<T>

export const api = {
  getSettings: () => inv<AppSettings>('settings:get'),
  setSettings: (patch: Partial<AppSettings>) => inv<AppSettings>('settings:set', patch),
  getStatus: () => inv<ServiceStatus>('status:get'),
  requestMic: () => inv<boolean>('setup:requestMic'),
  requestAccessibility: () => inv<boolean>('setup:requestAccessibility'),
  downloadWhisper: () => inv<void>('model:downloadWhisper'),
  pullOllama: () => inv<void>('model:pullOllama'),

  listDictionary: () => inv<DictionaryEntry[]>('dict:list'),
  saveDictionary: (e: Partial<DictionaryEntry>) => inv<void>('dict:save', e),
  deleteDictionary: (id: number) => inv<void>('dict:delete', id),

  listReplacements: () => inv<Replacement[]>('repl:list'),
  saveReplacement: (r: Partial<Replacement>) => inv<void>('repl:save', r),
  deleteReplacement: (id: number) => inv<void>('repl:delete', id),

  listSnippets: () => inv<Snippet[]>('snip:list'),
  saveSnippet: (s: Partial<Snippet>) => inv<void>('snip:save', s),
  deleteSnippet: (id: number) => inv<void>('snip:delete', id),

  listProfiles: () => inv<AppProfile[]>('profiles:list'),
  saveProfile: (p: Partial<AppProfile>) => inv<void>('profiles:save', p),
  deleteProfile: (id: number) => inv<void>('profiles:delete', id),
  recentApps: () => inv<{ app_id: string; app_name: string | null }[]>('profiles:recentApps'),

  listHistory: (q: string) => inv<HistoryEntry[]>('history:list', q),
  clearHistory: () => inv<void>('history:clear'),

  onPipeline: (cb: (e: PipelineEvent) => void) =>
    window.flowdesk.on('pipeline:event', (p) => cb(p as PipelineEvent)),
  onProgress: (cb: (p: DownloadProgress) => void) =>
    window.flowdesk.on('model:progress', (p) => cb(p as DownloadProgress))
}
