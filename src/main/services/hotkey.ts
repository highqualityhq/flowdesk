import { uIOhook, UiohookKey } from 'uiohook-napi'
import type { HotkeyName } from '../../shared/types'

const KEYCODES: Record<HotkeyName, number> = {
  RightAlt: UiohookKey.AltRight,
  RightCtrl: UiohookKey.CtrlRight,
  RightCmd: UiohookKey.MetaRight,
  F8: UiohookKey.F8
}

export const HOTKEY_LABELS: Record<HotkeyName, string> = {
  RightAlt: 'Right Option (⌥)',
  RightCtrl: 'Right Control',
  RightCmd: 'Right Command (⌘)',
  F8: 'F8'
}

interface Handlers {
  onDown(): void
  onUp(): void
  onCancel(): void
}

export class HotkeyService {
  private held = false
  private listenersRegistered = false
  private active = false
  private retryTimer: NodeJS.Timeout | null = null
  enabled = true

  constructor(
    private getKey: () => HotkeyName,
    private handlers: Handlers
  ) {}

  /** True when the low-level keyboard hook is running (requires Accessibility on macOS). */
  isActive(): boolean {
    return this.active
  }

  start(): void {
    if (!this.listenersRegistered) {
      this.listenersRegistered = true

      uIOhook.on('keydown', (e) => {
        if (!this.enabled) return
        if (e.keycode === UiohookKey.Escape && this.held) {
          this.held = false
          this.handlers.onCancel()
          return
        }
        // keydown auto-repeats while held — only the first one counts
        if (e.keycode === KEYCODES[this.getKey()] && !this.held) {
          this.held = true
          this.handlers.onDown()
        }
      })

      uIOhook.on('keyup', (e) => {
        if (e.keycode === KEYCODES[this.getKey()] && this.held) {
          this.held = false
          this.handlers.onUp()
        }
      })
    }
    this.tryStart()
  }

  /**
   * Starting the hook throws on macOS until the app is granted Accessibility.
   * Keep retrying quietly so it comes alive the moment permission is granted,
   * without the user needing to restart the app.
   */
  private tryStart(): void {
    if (this.active) return
    try {
      uIOhook.start()
      this.active = true
    } catch {
      this.retryTimer = setTimeout(() => this.tryStart(), 5000)
    }
  }

  stop(): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer)
      this.retryTimer = null
    }
    if (this.active) {
      this.active = false
      try {
        uIOhook.stop()
      } catch {
        // already stopped
      }
    }
  }
}
