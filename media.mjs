import { execFile } from 'node:child_process'
import { access, readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { BYTE_LIMIT, MAX_SECONDS, validateSticker, withStickerMetadata } from './webp.mjs'

const exec = promisify(execFile)
const videoFormats = {
  mp4: 'mov', mov: 'mov', webm: 'matroska', gif: 'gif', png: 'png_pipe',
  jpg: 'jpeg_pipe', jpeg: 'jpeg_pipe', webp: 'webp_pipe', bmp: 'bmp_pipe'
}
const audioFormats = { mp3: 'mp3', wav: 'wav', m4a: 'mov', aac: 'aac', ogg: 'ogg', opus: 'ogg', flac: 'flac' }
export const inputFormat = (ext, audio = false) => (audio ? audioFormats : videoFormats)[ext]
export const AUDIO_MIME = 'audio/ogg; codecs=opus'
const clamp = (value, min, max) => Math.max(min, Math.min(max, value))

let tools
export async function findTools() {
  const absolute = process.env.STUDIO_FFMPEG_DIR
  const names = process.platform === 'win32' ? ['ffmpeg.exe', 'ffprobe.exe'] : ['ffmpeg', 'ffprobe']
  if (absolute) return names.map(name => join(absolute, name))
  if (process.platform === 'win32') {
    const local = process.env.USERPROFILE && join(process.env.USERPROFILE, 'AppData', 'Local')
    const packages = local && join(local, 'Microsoft', 'WinGet', 'Packages')
    if (packages) {
      const entries = await readdir(packages).catch(() => [])
      for (const entry of entries.filter(name => name.startsWith('Gyan.FFmpeg_'))) {
        const folder = join(packages, entry)
        const versions = await readdir(folder).catch(() => [])
        for (const version of versions.sort().reverse()) {
          const paths = names.map(name => join(folder, version, 'bin', name))
          if (await Promise.all(paths.map(path => access(path))).then(() => true, () => false)) return paths
        }
      }
    }
  }
  return names
}

async function run(index, args) {
  const paths = await (tools ??= findTools())
  try {
    return (await exec(paths[index], args, { windowsHide: true, timeout: 90_000, maxBuffer: 12_000_000, encoding: 'buffer' })).stdout
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error('FFmpeg and FFprobe are required. See the README.')
    if (error.killed) throw new Error('Media processing timed out. Try a shorter or smaller file.')
    throw new Error('FFmpeg could not process this file or codec.')
  }
}

function input(file, ext, audio = false) {
  const format = inputFormat(ext, audio)
  if (!format) throw new Error('Unsupported input format.')
  const options = ['-protocol_whitelist', 'file', '-f', format]
  if (format === 'gif') options.push('-ignore_loop', '1')
  if (format === 'mov') options.push('-enable_drefs', '0')
  return [...options, '-i', file]
}
const outputBase = ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-filter_threads', '2']

export async function inspect(file, ext, audio = false) {
  const raw = await run(1, ['-v', 'error', ...input(file, ext, audio), '-show_format', '-show_streams', '-of', 'json'])
  const data = JSON.parse(raw)
  const v = data.streams.find(s => s.codec_type === 'video' && !s.disposition?.attached_pic)
  const a = data.streams.find(s => s.codec_type === 'audio')
  if (audio) {
    if (!a) throw new Error('The selected file has no audio stream.')
    return { duration: Number(a.duration || data.format.duration) || 0, audioIndex: a.index }
  }
  if (!v?.width || !v.height || v.width * v.height > 40_000_000) throw new Error('Use a supported image or video under 40 megapixels.')
  const ratio = v.sample_aspect_ratio?.split(':').map(Number)
  const sar = ratio?.[0] && ratio?.[1] ? ratio[0] / ratio[1] : 1
  const rotated = Math.abs(v.side_data_list?.find(s => s.rotation !== undefined)?.rotation ?? 0) % 180 > 45
  const w = rotated ? v.height : v.width
  const h = rotated ? v.width : v.height
  const width = Math.max(2, Math.round((rotated ? w : w * sar) / 2) * 2)
  const height = Math.max(2, Math.round((rotated ? h * sar : h) / 2) * 2)
  if (width * height > 40_000_000) throw new Error('The display dimensions are too large.')
  const staticImage = !['mp4', 'mov', 'webm', 'gif'].includes(ext)
  const duration = staticImage ? 0 : Number(v.duration || data.format.duration)
  if (!staticImage && (!Number.isFinite(duration) || duration < 0.2)) throw new Error('The clip must be at least 0.2 seconds.')
  return { width, height, duration, staticImage, videoIndex: v.index, audioIndex: a?.index }
}

export function editSettings(meta, options) {
  const start = Number(options.start)
  const seconds = Number(options.seconds)
  const fraction = Number(options.zoom)
  const centerX = Number(options.x)
  const centerY = Number(options.y)
  if (![start, seconds, fraction, centerX, centerY].every(Number.isFinite) ||
      start < 0 || seconds < 0.2 || seconds > MAX_SECONDS ||
      (!meta.staticImage && start + seconds > meta.duration + 0.001) ||
      (meta.staticImage && start !== 0) || fraction < 0.25 || fraction > 1 ||
      [centerX, centerY].some(value => value < 0 || value > 1)) {
    throw new Error('Check the crop and trim values. Clips can run from 0.2 to 10 seconds.')
  }
  const size = Math.max(2, Math.floor(Math.min(meta.width, meta.height) * fraction / 2) * 2)
  const position = (center, edge) => clamp(Math.round((center * edge - size / 2) / 2) * 2, 0, edge - size)
  return { start, seconds, size, x: position(centerX, meta.width), y: position(centerY, meta.height) }
}

export async function analyze(file, ext, meta, start = 0, seconds = Math.min(10, meta.duration)) {
  const seek = meta.staticImage ? 0 : clamp(start + seconds * 0.12, 0, Math.max(0, meta.duration - 0.05))
  const head = [...outputBase, '-ss', String(seek), ...input(file, ext), '-map', '0:' + meta.videoIndex]
  const w = Math.max(8, Math.round(96 * meta.width / Math.max(meta.width, meta.height)))
  const h = Math.max(8, Math.round(96 * meta.height / Math.max(meta.width, meta.height)))
  const [poster, raw] = await Promise.all([
    run(0, [...head, '-vf', 'scale=' + meta.width + ':' + meta.height + ',setsar=1,scale=800:800:force_original_aspect_ratio=decrease',
      '-frames:v', '1', '-c:v', 'mjpeg', '-f', 'image2pipe', 'pipe:1']),
    run(0, [...head, '-vf', 'scale=' + w + ':' + h + ',format=gray',
      ...(meta.staticImage || seconds < 0.5 ? [] : [ '-r', String(3 / seconds), '-t', String(seconds * 0.88) ]),
      '-threads', '1', '-frames:v', meta.staticImage ? '1' : '3', '-f', 'rawvideo', 'pipe:1'])
  ])
  let weight = 0
  let px = 0
  let py = 0
  const frameSize = w * h
  for (let base = 0; base + frameSize <= raw.length; base += frameSize) {
    for (let row = 2; row < h - 2; row++) {
      for (let col = 2; col < w - 2; col++) {
        const n = base + row * w + col
        const edge = Math.abs(raw[n - 1] - raw[n + 1]) + Math.abs(raw[n - w] - raw[n + w])
        const motion = base ? Math.abs(raw[n] - raw[n - frameSize]) : 0
        const value = Math.min(160, Math.max(0, edge - 10) + motion * 2)
        weight += value
        px += value * (col + 0.5) / w
        py += value * (row + 0.5) / h
      }
    }
  }
  return { poster, center: { x: weight ? px / weight : 0.5, y: weight ? py / weight : 0.5 } }
}

export async function convert(source, meta, sidecar, options, directory) {
  const { start, seconds, size, x, y } = editSettings(meta, options)
  const original = meta.audioIndex !== undefined
  if (!original && !sidecar) throw new Error('Add a local audio file for this silent source.')
  const audioFile = original ? source : sidecar
  const track = original ? meta.audioIndex : sidecar.meta.audioIndex
  const audioPath = join(directory, 'sound.ogg')
  const stage = join(directory, 'audio-stage.ogg')
  const audioSeconds = Math.max(0.15, seconds - 0.05)
  await run(0, [...outputBase, '-ss', String(original ? start : 0), ...input(audioFile.path, audioFile.ext, !original),
    '-map', '0:' + track, '-vn', '-sn', '-dn', '-map_metadata', '-1', '-af', 'apad',
    '-t', String(audioSeconds), '-ar', '48000', '-ac', '2', '-c:a', 'libopus', '-b:a', '64k', stage])
  await run(0, [...outputBase, ...input(stage, 'ogg', true), '-map', '0:a:0', '-map_metadata', '-1',
    '-t', String(audioSeconds), '-ar', '48000', '-ac', '1', '-c:a', 'libopus', '-b:a', '32k', '-vbr', 'off', audioPath])
  const audio = await readFile(audioPath)
  const clip = JSON.parse(await run(1, ['-v', 'error', ...input(audioPath, 'ogg', true), '-show_streams', '-of', 'json'])).streams[0]
  const actualAudio = Number(clip.duration)
  if (clip.codec_name !== 'opus' || clip.channels !== 1 || Number(clip.sample_rate) !== 48_000 ||
      !Number.isFinite(actualAudio) || Math.abs(actualAudio - audioSeconds) > 0.05) throw new Error('Audio validation failed.')
  const crop = 'scale=' + meta.width + ':' + meta.height + ',setsar=1,crop=' + size + ':' + size +
    ':' + x + ':' + y + ',scale=512:512:flags=lanczos,format=yuva420p'
  const stickerPath = join(directory, 'encoded.webp')
  for (const [fps, quality] of [[15, 78], [12, 66], [10, 52], [8, 38], [6, 26], [4, 14], [3, 8], [2, 4], [1, 1]]) {
    const filter = meta.staticImage ? crop : 'fps=' + fps + ':start_time=0:round=up,' + crop
    await run(0, [...outputBase, '-ss', String(start), ...input(source.path, source.ext),
      '-map', '0:' + meta.videoIndex, '-an', '-sn', '-dn', '-map_metadata', '-1', '-vf', filter,
      ...(meta.staticImage ? ['-frames:v', '1'] : ['-t', String(seconds)]),
      '-threads', '2', '-c:v', meta.staticImage ? 'libwebp' : 'libwebp_anim', '-quality', String(quality),
      '-compression_level', '4', '-loop', '0', '-f', 'webp', stickerPath])
    const sticker = withStickerMetadata(await readFile(stickerPath), audio, seconds)
    if (sticker.length > BYTE_LIMIT) continue
    const validation = validateSticker(sticker, audio)
    if (Math.abs(validation.milliseconds / 1000 - actualAudio) > Math.max(0.25, 1 / fps + 0.1)) {
      throw new Error('Sticker and audio durations differ. Try trimming a slightly shorter clip.')
    }
    return { sticker, audio, seconds: actualAudio, ...validation }
  }
  throw new Error('The sticker is over 950 KB. Trim the clip or crop more tightly.')
}
