import { app, Menu, nativeImage, Tray } from 'electron'
import type { PipelineStatus } from '../../shared/types'

// 16x16 white microphone glyph, used on platforms without text tray titles (Windows)
const TRAY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAOElEQVR42mNgGLTg////Ff8RoIIcA1DAqAHkGUBeLAAVbyFHDkXRf9xgC1nhQElqpE4MUOwSmgIAKou7+ZyWin4AAAAASUVORK5CYII='

interface TrayDeps {
  onToggleEnabled(enabled: boolean): void
  onOpenSettings(): void
  getStatusLines(): string[]
}

export class TrayService {
  private tray: Tray | null = null
  private enabled = true

  constructor(private deps: TrayDeps) {}

  create(): void {
    if (process.platform === 'darwin') {
      this.tray = new Tray(nativeImage.createEmpty())
      this.tray.setTitle('🎙')
    } else {
      this.tray = new Tray(nativeImage.createFromBuffer(Buffer.from(TRAY_PNG_BASE64, 'base64')))
    }
    this.tray.setToolTip('FlowDesk — hold your hotkey to dictate')
    this.rebuildMenu()
    this.tray.on('double-click', () => this.deps.onOpenSettings())
  }

  isEnabled(): boolean {
    return this.enabled
  }

  setPipelineStatus(status: PipelineStatus): void {
    if (process.platform !== 'darwin' || !this.tray) return
    const titles: Partial<Record<PipelineStatus, string>> = {
      recording: '🔴',
      transcribing: '✍️',
      cleaning: '✨',
      injecting: '📋'
    }
    this.tray.setTitle(this.enabled ? (titles[status] ?? '🎙') : '🎙 𝘇')
  }

  rebuildMenu(): void {
    if (!this.tray) return
    const statusLines = this.deps.getStatusLines()
    const menu = Menu.buildFromTemplate([
      { label: 'FlowDesk', enabled: false },
      ...statusLines.map((label) => ({ label, enabled: false })),
      { type: 'separator' as const },
      {
        label: 'Dictation enabled',
        type: 'checkbox' as const,
        checked: this.enabled,
        click: (item) => {
          this.enabled = item.checked
          this.deps.onToggleEnabled(this.enabled)
          this.setPipelineStatus('idle')
        }
      },
      { label: 'Settings…', click: () => this.deps.onOpenSettings() },
      { type: 'separator' as const },
      { label: 'Quit FlowDesk', click: () => app.quit() }
    ])
    this.tray.setContextMenu(menu)
  }
}
