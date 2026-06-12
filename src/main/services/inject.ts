import { clipboard } from 'electron'
import { execFile } from 'child_process'
import type { InjectionMode } from '../../shared/types'

function runOsascript(script: string): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile('osascript', ['-e', script], { timeout: 10000 }, (err) =>
      err ? reject(err) : resolve()
    )
  })
}

function runPowershell(command: string): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', command],
      { timeout: 10000 },
      (err) => (err ? reject(err) : resolve())
    )
  })
}

function escapeAppleScriptString(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

async function typeTextMac(text: string): Promise<void> {
  const lines = text.split('\n')
  const parts: string[] = []
  lines.forEach((line, i) => {
    if (line) parts.push(`keystroke "${escapeAppleScriptString(line)}"`)
    if (i < lines.length - 1) parts.push('key code 36') // return
  })
  if (!parts.length) return
  await runOsascript(`tell application "System Events"\n${parts.join('\n')}\nend tell`)
}

/**
 * Inject text into the focused app. Default strategy: save clipboard → write text →
 * synthetic paste chord → restore clipboard. 'type' mode simulates keystrokes for
 * paste-hostile apps.
 */
export async function injectText(text: string, mode: InjectionMode): Promise<void> {
  if (process.platform === 'darwin' && mode === 'type') {
    await typeTextMac(text)
    return
  }

  const previous = clipboard.readText()
  clipboard.writeText(text)
  try {
    if (process.platform === 'darwin') {
      await runOsascript('tell application "System Events" to keystroke "v" using command down')
    } else {
      await runPowershell(
        `Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('^v')`
      )
    }
  } finally {
    // restore the user's clipboard once the paste has landed
    setTimeout(() => {
      if (clipboard.readText() === text) clipboard.writeText(previous)
    }, 400)
  }
}
