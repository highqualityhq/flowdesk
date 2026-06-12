import { app } from 'electron'
import { initDatabase } from './db/database'
import { Repos } from './db/repos'
import { SettingsService } from './services/settings'
import { HotkeyService, HOTKEY_LABELS } from './services/hotkey'
import { AudioService } from './services/audio'
import { AsrService } from './services/asr'
import { CleanupService } from './services/cleanup'
import { ModelService } from './services/models'
import { DictationPipeline } from './services/pipeline'
import { WindowManager } from './services/windows'
import { TrayService } from './services/tray'
import { registerIpc } from './ipc'

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  void main()
}

async function main(): Promise<void> {
  await app.whenReady()

  // tray app: no dock icon, closing windows doesn't quit
  if (process.platform === 'darwin') app.dock?.hide()
  app.on('window-all-closed', () => {
    /* keep running in tray */
  })

  const db = initDatabase()
  const repos = new Repos(db)
  const settings = new SettingsService(db)

  const windows = new WindowManager()
  const audio = new AudioService(() => windows.getCaptureWindow())
  const asr = new AsrService(settings)
  const cleanup = new CleanupService(settings)

  const tray = new TrayService({
    onToggleEnabled: (enabled) => {
      hotkey.enabled = enabled
    },
    onOpenSettings: () => windows.openSettings(),
    getStatusLines: () => {
      const s = settings.get()
      return [
        `Hotkey: hold ${HOTKEY_LABELS[s.hotkey]}`,
        `ASR: whisper.cpp ${asr.isRunning() ? '(running)' : '(starts on first use)'}`,
        `Cleanup: ${s.cleanupEnabled ? s.ollamaModel : 'off'}`
      ]
    }
  })

  const models = new ModelService(settings, (p) => windows.broadcast('model:progress', p))

  const pipeline = new DictationPipeline(settings, repos, audio, asr, cleanup, (e) => {
    windows.handlePipelineEvent(e)
    windows.broadcast('pipeline:event', e)
    if (e.level === undefined) tray.setPipelineStatus(e.status)
  })

  const hotkey = new HotkeyService(() => settings.get().hotkey, {
    onDown: () => pipeline.onHotkeyDown(),
    onUp: () => void pipeline.onHotkeyUp(),
    onCancel: () => pipeline.cancel()
  })

  registerIpc({ settings, repos, asr, cleanup, models, audio, tray, hotkey })

  tray.create()
  windows.createCaptureWindow()
  windows.createHudWindow()

  const captureWin = windows.getCaptureWindow()
  captureWin?.webContents.once('did-finish-load', () => {
    audio.configure(settings.get().keepMicOpen)
  })

  hotkey.start()

  // open settings on first run (or when core pieces are missing) so setup is guided
  const status = { binary: asr.resolveBinary(), model: models.whisperModelExists() }
  if (!status.binary || !status.model) windows.openSettings()

  // warm services so the first dictation is fast
  if (status.binary && status.model) {
    asr.ensureRunning().catch(() => {})
  }
  void cleanup.warmup()

  app.on('before-quit', () => {
    hotkey.stop()
    asr.stop()
  })

  app.on('second-instance', () => windows.openSettings())
  app.on('activate', () => windows.openSettings())
}
