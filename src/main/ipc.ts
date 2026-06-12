import { ipcMain, systemPreferences } from 'electron'
import { existsSync } from 'fs'
import type { AppSettings, ServiceStatus } from '../shared/types'
import type { Repos } from './db/repos'
import type { SettingsService } from './services/settings'
import type { AsrService } from './services/asr'
import type { CleanupService } from './services/cleanup'
import type { ModelService } from './services/models'
import type { AudioService } from './services/audio'
import type { TrayService } from './services/tray'
import type { HotkeyService } from './services/hotkey'

interface IpcDeps {
  settings: SettingsService
  repos: Repos
  asr: AsrService
  cleanup: CleanupService
  models: ModelService
  audio: AudioService
  tray: TrayService
  hotkey: HotkeyService
}

export function registerIpc(deps: IpcDeps): void {
  const { settings, repos, asr, cleanup, models, audio, tray, hotkey } = deps

  // ---- settings ----
  ipcMain.handle('settings:get', () => settings.get())
  ipcMain.handle('settings:set', (_e, patch: Partial<AppSettings>) => {
    const before = settings.get()
    const after = settings.set(patch)
    if (patch.keepMicOpen !== undefined && patch.keepMicOpen !== before.keepMicOpen) {
      audio.configure(after.keepMicOpen)
    }
    if (
      (patch.whisperModelPath && patch.whisperModelPath !== before.whisperModelPath) ||
      (patch.whisperServerPath !== undefined && patch.whisperServerPath !== before.whisperServerPath) ||
      (patch.whisperPort && patch.whisperPort !== before.whisperPort)
    ) {
      asr.stop() // restarts lazily with new config
    }
    if (patch.ollamaModel && patch.ollamaModel !== before.ollamaModel) {
      void cleanup.warmup()
    }
    tray.rebuildMenu()
    return after
  })

  // ---- status / setup ----
  ipcMain.handle('status:get', async (): Promise<ServiceStatus> => {
    const s = settings.get()
    const ollama = await cleanup.status()
    const binary = asr.resolveBinary()
    return {
      whisper: {
        binary,
        binaryFound: binary !== null,
        modelPath: s.whisperModelPath,
        modelFound: existsSync(s.whisperModelPath),
        serverRunning: asr.isRunning()
      },
      ollama: {
        reachable: ollama.reachable,
        model: s.ollamaModel,
        modelAvailable: ollama.modelAvailable,
        availableModels: ollama.availableModels
      },
      permissions: {
        microphone:
          process.platform === 'darwin'
            ? systemPreferences.getMediaAccessStatus('microphone')
            : 'granted',
        accessibility:
          process.platform === 'darwin'
            ? systemPreferences.isTrustedAccessibilityClient(false)
            : true
      },
      hotkeyActive: hotkey.isActive(),
      dictationEnabled: tray.isEnabled()
    }
  })

  ipcMain.handle('setup:requestMic', async () => {
    if (process.platform === 'darwin') {
      return systemPreferences.askForMediaAccess('microphone')
    }
    return true
  })

  ipcMain.handle('setup:requestAccessibility', () => {
    if (process.platform === 'darwin') {
      return systemPreferences.isTrustedAccessibilityClient(true)
    }
    return true
  })

  ipcMain.handle('model:downloadWhisper', () => models.downloadWhisperModel())
  ipcMain.handle('model:pullOllama', () => models.pullOllamaModel())

  // ---- dictionary ----
  ipcMain.handle('dict:list', () => repos.listDictionary())
  ipcMain.handle('dict:save', (_e, entry) => repos.saveDictionary(entry))
  ipcMain.handle('dict:delete', (_e, id: number) => repos.deleteDictionary(id))

  // ---- replacements ----
  ipcMain.handle('repl:list', () => repos.listReplacements())
  ipcMain.handle('repl:save', (_e, r) => repos.saveReplacement(r))
  ipcMain.handle('repl:delete', (_e, id: number) => repos.deleteReplacement(id))

  // ---- snippets ----
  ipcMain.handle('snip:list', () => repos.listSnippets())
  ipcMain.handle('snip:save', (_e, s2) => repos.saveSnippet(s2))
  ipcMain.handle('snip:delete', (_e, id: number) => repos.deleteSnippet(id))

  // ---- app profiles ----
  ipcMain.handle('profiles:list', () => repos.listProfiles())
  ipcMain.handle('profiles:save', (_e, p) => repos.saveProfile(p))
  ipcMain.handle('profiles:delete', (_e, id: number) => repos.deleteProfile(id))
  ipcMain.handle('profiles:recentApps', () => repos.recentAppIds())

  // ---- history ----
  ipcMain.handle('history:list', (_e, query: string) => repos.listHistory(query ?? ''))
  ipcMain.handle('history:clear', () => repos.clearHistory())
}
