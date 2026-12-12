import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

export const SIZE = 512
export const BYTE_LIMIT = 950_000
export const MAX_SECONDS = 10
export const digest = bytes => createHash('sha256').update(bytes).digest()

let rust
try {
  const module = new WebAssembly.Module(readFileSync(new URL('./studio-media.wasm', import.meta.url)))
  rust = new WebAssembly.Instance(module).exports
} catch (error) {
  if (error.code !== 'ENOENT') throw error
}

const validationErrors = [null, 'Sticker media exceeds 950 KB.', 'Invalid WebP container.',
  'Truncated WebP header.', 'Truncated WebP chunk.', 'Invalid sound sticker metadata.',
  'Invalid animation frame.', 'Animation frame has no duration.', 'Animation exceeds the duration limit.',
  'Invalid Ogg audio.', 'Expected 48 kHz mono Ogg Opus.']

function validateInRust(webp, audio) {
  if (webp.length > BYTE_LIMIT || audio.length > BYTE_LIMIT) throw new Error(validationErrors[1])
  const exif = soundExif(audio)
  const length = webp.length + audio.length + exif.length
  const pointer = rust.studio_alloc(length)
  if (!pointer) throw new Error('Could not allocate sticker validation memory.')
  try {
    const input = new Uint8Array(rust.memory.buffer, pointer, length)
    input.set(webp)
    input.set(audio, webp.length)
    input.set(exif, webp.length + audio.length)
    const result = rust.studio_validate(pointer, webp.length, audio.length, exif.length)
    const milliseconds = Number(result >> 32n)
    const frames = Number(result & 0xffffffffn)
    if (!milliseconds) throw new Error(validationErrors[frames] || 'Invalid sound sticker.')
    return { milliseconds, frames }
  } finally {
    rust.studio_free(pointer, length)
  }
}

function riffChunk(name, payload) {
  const header = Buffer.alloc(8)
  header.write(name)
  header.writeUInt32LE(payload.length, 4)
  return Buffer.concat([header, payload, Buffer.alloc(payload.length % 2)])
}

function readChunks(bytes) {
  if (bytes.length < 12 || bytes.toString('ascii', 0, 4) !== 'RIFF' ||
      bytes.readUInt32LE(4) !== bytes.length - 8 || bytes.toString('ascii', 8, 12) !== 'WEBP') {
    throw new Error('Invalid WebP container.')
  }
  const chunks = []
  for (let offset = 12; offset < bytes.length;) {
    if (offset + 8 > bytes.length) throw new Error('Truncated WebP header.')
    const length = bytes.readUInt32LE(offset + 4)
    const end = offset + 8 + length
    if (end + length % 2 > bytes.length) throw new Error('Truncated WebP chunk.')
    chunks.push([bytes.toString('ascii', offset, offset + 4), bytes.subarray(offset + 8, end)])
    offset = end + length % 2
  }
  return chunks
}

function soundExif(audio) {
  const data = Buffer.from(JSON.stringify({
    'sticker-pack-id': 'local.sound-sticker-studio',
    'sticker-pack-name': 'Sound Sticker Studio',
    'sticker-pack-publisher': '',
    'sound-sha256': digest(audio).toString('base64'),
    emojis: ['🔊']
  }))
  const tiff = Buffer.alloc(26)
  tiff.write('MM')
  tiff.writeUInt16BE(42, 2)
  tiff.writeUInt32BE(8, 4)
  tiff.writeUInt16BE(1, 8)
  tiff.writeUInt16BE(0x5741, 10)
  tiff.writeUInt16BE(7, 12)
  tiff.writeUInt32BE(data.length, 14)
  tiff.writeUInt32BE(tiff.length, 18)
  return Buffer.concat([tiff, data])
}

export function withStickerMetadata(webp, audio, seconds) {
  const input = readChunks(webp)
  let frames = input.filter(([name]) => name === 'ANMF')
  const feature = Buffer.alloc(10)
  const sourceFlags = input.find(([name]) => name === 'VP8X')?.[1][0] ?? 0
  const staticAlpha = input.some(([name, bytes]) =>
    name === 'ALPH' || (name === 'VP8L' && bytes.length >= 5 && Boolean(bytes[4] & 0x10)))
  feature[0] = 0x0a | (sourceFlags & 0x10) | (staticAlpha ? 0x10 : 0)
  feature.writeUIntLE(SIZE - 1, 4, 3)
  feature.writeUIntLE(SIZE - 1, 7, 3)
  if (!frames.length) {
    const image = input.filter(([name]) => ['ALPH', 'VP8 ', 'VP8L'].includes(name))
    if (!image.some(([name]) => name.startsWith('VP8'))) throw new Error('WebP frame missing.')
    const header = Buffer.alloc(16)
    header.writeUIntLE(SIZE - 1, 6, 3)
    header.writeUIntLE(SIZE - 1, 9, 3)
    header.writeUIntLE(Math.round(seconds * 1000), 12, 3)
    header[15] = 2
    frames = [['ANMF', Buffer.concat([header, ...image.map(([name, data]) => riffChunk(name, data))])]]
  }
  const body = Buffer.concat([
    Buffer.from('WEBP'), riffChunk('VP8X', feature), riffChunk('ANIM', Buffer.alloc(6)),
    ...frames.map(([name, data]) => riffChunk(name, data)), riffChunk('EXIF', soundExif(audio))
  ])
  const header = Buffer.alloc(8)
  header.write('RIFF')
  header.writeUInt32LE(body.length, 4)
  return Buffer.concat([header, body])
}

export function validateSticker(webp, audio) {
  if (rust) return validateInRust(webp, audio)
  if (webp.length > BYTE_LIMIT || audio.length > BYTE_LIMIT) throw new Error('Sticker media exceeds 950 KB.')
  const chunks = readChunks(webp)
  const feature = chunks[0]?.[1]
  const frames = chunks.filter(([name]) => name === 'ANMF')
  const exif = chunks.at(-1)
  if (chunks[0]?.[0] !== 'VP8X' || feature.length !== 10 || (feature[0] & 0x0a) !== 0x0a ||
      feature.readUIntLE(4, 3) + 1 !== SIZE || feature.readUIntLE(7, 3) + 1 !== SIZE ||
      chunks[1]?.[0] !== 'ANIM' || !frames.length || exif?.[0] !== 'EXIF' ||
      !exif[1].equals(soundExif(audio))) throw new Error('Invalid sound sticker metadata.')
  let milliseconds = 0
  for (const [, frame] of frames) {
    if (frame.length < 25 || frame.readUIntLE(0, 3) * 2 + frame.readUIntLE(6, 3) + 1 > SIZE ||
        frame.readUIntLE(3, 3) * 2 + frame.readUIntLE(9, 3) + 1 > SIZE) {
      throw new Error('Invalid animation frame.')
    }
    const duration = frame.readUIntLE(12, 3)
    if (!duration) throw new Error('Animation frame has no duration.')
    milliseconds += duration
  }
  if (milliseconds > MAX_SECONDS * 1000 + 150) throw new Error('Animation exceeds the duration limit.')
  if (audio.toString('ascii', 0, 4) !== 'OggS' || audio.length < 47) throw new Error('Invalid Ogg audio.')
  const opus = 27 + audio[26]
  if (audio.toString('ascii', opus, opus + 8) !== 'OpusHead' || audio[opus + 9] !== 1 ||
      opus + 19 > audio.length || audio.readUInt32LE(opus + 12) !== 48_000) {
    throw new Error('Expected 48 kHz mono Ogg Opus.')
  }
  return { milliseconds, frames: frames.length }
}
