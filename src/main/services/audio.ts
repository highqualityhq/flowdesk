import { ipcMain, type BrowserWindow } from 'electron'

export class AudioService {
  private chunks: Int16Array[] = []
  private recording = false
  private levelCb: ((level: number) => void) | null = null

  constructor(private getCaptureWindow: () => BrowserWindow | null) {
    ipcMain.on('audio:chunk', (_e, buf: ArrayBuffer) => {
      if (!this.recording) return
      const samples = new Int16Array(buf)
      this.chunks.push(samples)
      if (this.levelCb) {
        let sum = 0
        for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i]
        const rms = Math.sqrt(sum / samples.length) / 32768
        this.levelCb(Math.min(1, rms * 6))
      }
    })
  }

  onLevel(cb: (level: number) => void): void {
    this.levelCb = cb
  }

  configure(keepMicOpen: boolean): void {
    this.getCaptureWindow()?.webContents.send('capture:config', { keepMicOpen })
  }

  start(): void {
    this.chunks = []
    this.recording = true
    this.getCaptureWindow()?.webContents.send('capture:start')
  }

  async stop(): Promise<Int16Array> {
    this.getCaptureWindow()?.webContents.send('capture:stop')
    // let in-flight chunks land
    await new Promise((r) => setTimeout(r, 120))
    this.recording = false
    const total = this.chunks.reduce((n, c) => n + c.length, 0)
    const out = new Int16Array(total)
    let o = 0
    for (const c of this.chunks) {
      out.set(c, o)
      o += c.length
    }
    this.chunks = []
    return out
  }

  cancel(): void {
    this.recording = false
    this.chunks = []
    this.getCaptureWindow()?.webContents.send('capture:stop')
  }
}
