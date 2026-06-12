import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('captureApi', {
  sendChunk: (buf: ArrayBuffer): void => ipcRenderer.send('audio:chunk', buf),
  onStart: (cb: () => void): void => {
    ipcRenderer.on('capture:start', () => cb())
  },
  onStop: (cb: () => void): void => {
    ipcRenderer.on('capture:stop', () => cb())
  },
  onConfig: (cb: (cfg: { keepMicOpen: boolean }) => void): void => {
    ipcRenderer.on('capture:config', (_e, cfg) => cb(cfg))
  }
})
