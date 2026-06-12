import { contextBridge, ipcRenderer } from 'electron'

const INVOKE_CHANNELS = new Set([
  'settings:get',
  'settings:set',
  'status:get',
  'setup:requestMic',
  'setup:requestAccessibility',
  'model:downloadWhisper',
  'model:pullOllama',
  'dict:list',
  'dict:save',
  'dict:delete',
  'repl:list',
  'repl:save',
  'repl:delete',
  'snip:list',
  'snip:save',
  'snip:delete',
  'profiles:list',
  'profiles:save',
  'profiles:delete',
  'profiles:recentApps',
  'history:list',
  'history:clear'
])

const EVENT_CHANNELS = new Set(['pipeline:event', 'model:progress'])

contextBridge.exposeInMainWorld('flowdesk', {
  invoke: (channel: string, ...args: unknown[]): Promise<unknown> => {
    if (!INVOKE_CHANNELS.has(channel)) return Promise.reject(new Error(`Blocked channel ${channel}`))
    return ipcRenderer.invoke(channel, ...args)
  },
  on: (channel: string, cb: (payload: unknown) => void): (() => void) => {
    if (!EVENT_CHANNELS.has(channel)) return () => {}
    const listener = (_e: unknown, payload: unknown): void => cb(payload)
    ipcRenderer.on(channel, listener as never)
    return () => ipcRenderer.removeListener(channel, listener as never)
  }
})
