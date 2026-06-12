import { execFile } from 'child_process'

export interface AppContext {
  appId: string | null
  appName: string | null
}

const MAC_SCRIPT = `tell application "System Events"
  set p to first application process whose frontmost is true
  set bid to ""
  try
    set bid to bundle identifier of p
  end try
  return bid & "|" & (name of p)
end tell`

/** Identify the focused application (used for app-specific styles + injected back into). */
export function frontmostApp(): Promise<AppContext> {
  return new Promise((resolve) => {
    if (process.platform === 'darwin') {
      const child = execFile(
        'osascript',
        ['-e', MAC_SCRIPT],
        { timeout: 1500 },
        (err, stdout) => {
          if (err) return resolve({ appId: null, appName: null })
          const [bid, name] = stdout.trim().split('|')
          resolve({ appId: bid || name || null, appName: name || null })
        }
      )
      child.on('error', () => resolve({ appId: null, appName: null }))
    } else if (process.platform === 'win32') {
      const ps = `Add-Type @"
using System;using System.Runtime.InteropServices;
public class FW {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
}
"@; $h=[FW]::GetForegroundWindow(); $procId=0; [FW]::GetWindowThreadProcessId($h,[ref]$procId)|Out-Null; (Get-Process -Id $procId).ProcessName`
      const child = execFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', ps],
        { timeout: 2500 },
        (err, stdout) => {
          if (err) return resolve({ appId: null, appName: null })
          const name = stdout.trim()
          resolve({ appId: name ? `${name.toLowerCase()}.exe` : null, appName: name || null })
        }
      )
      child.on('error', () => resolve({ appId: null, appName: null }))
    } else {
      resolve({ appId: null, appName: null })
    }
  })
}
