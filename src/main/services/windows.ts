import { BrowserWindow, screen, shell } from 'electron'
import { join } from 'path'
import type { PipelineEvent } from '../../shared/types'

function loadPage(win: BrowserWindow, page: string): void {
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) {
    void win.loadURL(`${devUrl}/${page}`)
  } else {
    void win.loadFile(join(__dirname, '../renderer', page))
  }
}

export class WindowManager {
  private settingsWin: BrowserWindow | null = null
  private hudWin: BrowserWindow | null = null
  private captureWin: BrowserWindow | null = null
  private hudHideTimer: NodeJS.Timeout | null = null

  createCaptureWindow(): BrowserWindow {
    if (this.captureWin && !this.captureWin.isDestroyed()) return this.captureWin
    this.captureWin = new BrowserWindow({
      show: false,
      webPreferences: {
        preload: join(__dirname, '../preload/capture.js'),
        backgroundThrottling: false
      }
    })
    loadPage(this.captureWin, 'capture.html')
    return this.captureWin
  }

  getCaptureWindow(): BrowserWindow | null {
    return this.captureWin && !this.captureWin.isDestroyed() ? this.captureWin : null
  }

  createHudWindow(): BrowserWindow {
    if (this.hudWin && !this.hudWin.isDestroyed()) return this.hudWin
    this.hudWin = new BrowserWindow({
      width: 320,
      height: 72,
      show: false,
      frame: false,
      transparent: true,
      resizable: false,
      movable: false,
      focusable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      hasShadow: false,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js')
      }
    })
    this.hudWin.setAlwaysOnTop(true, 'screen-saver')
    this.hudWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    this.hudWin.setIgnoreMouseEvents(true)
    loadPage(this.hudWin, 'hud.html')
    return this.hudWin
  }

  openSettings(): BrowserWindow {
    if (this.settingsWin && !this.settingsWin.isDestroyed()) {
      this.settingsWin.show()
      this.settingsWin.focus()
      return this.settingsWin
    }
    this.settingsWin = new BrowserWindow({
      width: 1000,
      height: 700,
      minWidth: 800,
      minHeight: 560,
      title: 'FlowDesk',
      webPreferences: {
        preload: join(__dirname, '../preload/index.js')
      }
    })
    this.settingsWin.webContents.setWindowOpenHandler(({ url }) => {
      void shell.openExternal(url)
      return { action: 'deny' }
    })
    loadPage(this.settingsWin, 'index.html')
    return this.settingsWin
  }

  /** Show the HUD near the bottom-center of the display the cursor is on. */
  private positionHud(): void {
    if (!this.hudWin) return
    const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
    const { x, y, width, height } = display.workArea
    const [w, h] = this.hudWin.getSize()
    this.hudWin.setPosition(Math.round(x + (width - w) / 2), Math.round(y + height - h - 24))
  }

  handlePipelineEvent(e: PipelineEvent): void {
    const hud = this.hudWin
    if (!hud || hud.isDestroyed()) return
    if (this.hudHideTimer) {
      clearTimeout(this.hudHideTimer)
      this.hudHideTimer = null
    }
    if (e.status === 'recording' && !hud.isVisible()) {
      this.positionHud()
      hud.showInactive()
    }
    if (e.status === 'idle') {
      this.hudHideTimer = setTimeout(() => hud.hide(), 150)
    }
  }

  broadcast(channel: string, payload: unknown): void {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) win.webContents.send(channel, payload)
    }
  }
}
