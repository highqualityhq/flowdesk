/**
 * Hidden audio-capture page. Opens the microphone, runs an AudioWorklet that
 * batches 16 kHz mono samples, and streams Int16 PCM chunks to the main process.
 *
 * Keeps a ~320 ms pre-roll ring buffer while idle (if keepMicOpen is enabled)
 * so the first syllable after the hotkey press is never lost.
 */

interface CaptureApi {
  sendChunk(buf: ArrayBuffer): void
  onStart(cb: () => void): void
  onStop(cb: () => void): void
  onConfig(cb: (cfg: { keepMicOpen: boolean }) => void): void
}

const api = (window as unknown as { captureApi: CaptureApi }).captureApi

const WORKLET_CODE = `
class PCMCapture extends AudioWorkletProcessor {
  constructor() {
    super()
    this.buf = []
    this.len = 0
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0]
    if (ch && ch.length) {
      this.buf.push(new Float32Array(ch))
      this.len += ch.length
      if (this.len >= 1024) {
        const out = new Float32Array(this.len)
        let o = 0
        for (const b of this.buf) { out.set(b, o); o += b.length }
        this.buf = []
        this.len = 0
        this.port.postMessage(out, [out.buffer])
      }
    }
    return true
  }
}
registerProcessor('pcm-capture', PCMCapture)
`

let micReady = false
let streaming = false
let keepMicOpen = true
const ring: Int16Array[] = [] // ~5 blocks of 1024 samples ≈ 320 ms
const RING_MAX = 5

function toInt16(f32: Float32Array): Int16Array {
  const out = new Int16Array(f32.length)
  for (let i = 0; i < f32.length; i++) {
    const v = Math.max(-1, Math.min(1, f32[i]))
    out[i] = v < 0 ? v * 0x8000 : v * 0x7fff
  }
  return out
}

function onSamples(f32: Float32Array): void {
  const pcm = toInt16(f32)
  if (streaming) {
    api.sendChunk(pcm.buffer as ArrayBuffer)
  } else {
    ring.push(pcm)
    if (ring.length > RING_MAX) ring.shift()
  }
}

async function ensureMic(): Promise<void> {
  if (micReady) return
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true
    }
  })
  const ctx = new AudioContext({ sampleRate: 16000 })
  const workletUrl = URL.createObjectURL(
    new Blob([WORKLET_CODE], { type: 'application/javascript' })
  )
  await ctx.audioWorklet.addModule(workletUrl)
  const source = ctx.createMediaStreamSource(stream)
  const node = new AudioWorkletNode(ctx, 'pcm-capture')
  node.port.onmessage = (ev: MessageEvent<Float32Array>) => onSamples(ev.data)
  source.connect(node)
  // worklet needs a destination to keep pulling in some Chromium versions;
  // route through a muted gain node
  const mute = ctx.createGain()
  mute.gain.value = 0
  node.connect(mute)
  mute.connect(ctx.destination)
  micReady = true
}

api.onConfig((cfg) => {
  keepMicOpen = cfg.keepMicOpen
  if (keepMicOpen) {
    void ensureMic().catch((e) => console.error('mic open failed', e))
  }
})

api.onStart(() => {
  void (async () => {
    try {
      await ensureMic()
      // flush pre-roll so speech that started right at the keypress is included
      for (const chunk of ring) api.sendChunk(chunk.buffer as ArrayBuffer)
      ring.length = 0
      streaming = true
    } catch (e) {
      console.error('capture start failed', e)
    }
  })()
})

api.onStop(() => {
  streaming = false
  ring.length = 0
})
