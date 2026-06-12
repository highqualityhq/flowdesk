const SAMPLE_RATE = 16000

/** Encode 16 kHz mono Int16 PCM into a WAV file buffer. */
export function encodeWav(pcm: Int16Array): Buffer {
  const dataSize = pcm.length * 2
  const buf = Buffer.alloc(44 + dataSize)
  buf.write('RIFF', 0)
  buf.writeUInt32LE(36 + dataSize, 4)
  buf.write('WAVE', 8)
  buf.write('fmt ', 12)
  buf.writeUInt32LE(16, 16) // fmt chunk size
  buf.writeUInt16LE(1, 20) // PCM
  buf.writeUInt16LE(1, 22) // mono
  buf.writeUInt32LE(SAMPLE_RATE, 24)
  buf.writeUInt32LE(SAMPLE_RATE * 2, 28) // byte rate
  buf.writeUInt16LE(2, 32) // block align
  buf.writeUInt16LE(16, 34) // bits per sample
  buf.write('data', 36)
  buf.writeUInt32LE(dataSize, 40)
  Buffer.from(pcm.buffer, pcm.byteOffset, dataSize).copy(buf, 44)
  return buf
}

/** Trim trailing near-silence so whisper doesn't decode dead air. */
export function trimTrailingSilence(pcm: Int16Array, threshold = 300): Int16Array {
  const frame = 160 // 10 ms
  let end = pcm.length
  while (end > frame) {
    let sum = 0
    for (let i = end - frame; i < end; i++) sum += Math.abs(pcm[i])
    if (sum / frame > threshold) break
    end -= frame
  }
  // keep 200 ms of padding after last speech
  return pcm.subarray(0, Math.min(pcm.length, end + 3200))
}
