import { createServer } from 'node:http'
import { execFile } from 'node:child_process'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pipeline } from 'node:stream/promises'
import { analyze, convert, editSettings, inputFormat, inspect } from './media.mjs'
import { pairingNumber, SendError, WhatsApp } from './whatsapp.mjs'

const host = '127.0.0.1'
const port = Number(process.env.STUDIO_TEST_PORT || 48761)
const origin = 'http://' + host + ':' + port
const android = process.argv.includes('--android')
const root = dirname(fileURLToPath(import.meta.url))
const home = process.platform === 'win32' ? (process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local')) :
  process.platform === 'darwin' ? join(homedir(), 'Library', 'Application Support') :
    (process.env.XDG_STATE_HOME || join(homedir(), '.local', 'state'))
const wa = new WhatsApp(join(home, 'SoundStickerStudio', 'auth'))
const token = randomBytes(32).toString('hex')
const openUrl = android ? origin + '#' + token : origin
const staticFiles = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/share.mjs': ['share.mjs', 'text/javascript; charset=utf-8'],
  '/studio.css': ['studio.css', 'text/css; charset=utf-8'],
  '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json'],
  '/icon-192.png': ['icon-192.png', 'image/png'],
  '/icon-512.png': ['icon-512.png', 'image/png'],
  '/studio-icon-192.png': ['studio-icon-192.png', 'image/png'],
  '/studio-icon-512.png': ['studio-icon-512.png', 'image/png']
}
let project
let working = false
let confirmation
let shuttingDown = false

function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type })
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body)
}

async function readBody(req, limit) {
  const declared = Number(req.headers['content-length'])
  if (!Number.isInteger(declared) || declared <= 0 || declared > limit) {
    throw new Error('File is empty or exceeds the upload limit.')
  }
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > limit) throw new Error('Upload is too large.')
    chunks.push(chunk)
  }
  if (total !== declared) throw new Error('Upload was interrupted.')
  return Buffer.concat(chunks)
}

async function json(req) {
  if (req.headers['content-type'] !== 'application/json') throw new Error('Expected JSON.')
  return JSON.parse((await readBody(req, 4096)).toString('utf8'))
}

async function writeUpload(req, path, limit) {
  const declared = Number(req.headers['content-length'])
  if (!Number.isInteger(declared) || declared <= 0 || declared > limit) {
    throw new Error('File is empty or exceeds the upload limit.')
  }
  async function* checked() {
    let total = 0
    for await (const chunk of req) {
      total += chunk.length
      if (total > declared) throw new Error('Upload is too large.')
      yield chunk
    }
    if (total !== declared) throw new Error('Upload was interrupted.')
  }
  await pipeline(checked(), createWriteStream(path, { flags: 'wx', mode: 0o600 }))
}

function view() {
  if (!project) return null
  const { meta, center, sidecar, media } = project
  return {
    meta, center, sidecar: Boolean(sidecar), ready: media ? {
      webp: media.sticker.length, audio: media.audio.length, seconds: media.seconds,
      milliseconds: media.milliseconds, frames: media.frames, id: media.id, settings: media.settings
    } : null
  }
}

async function fileUpload(req, isAudio) {
  const ext = req.headers['x-studio-extension']
  if (typeof ext !== 'string' || !/^[a-z0-9]{2,5}$/.test(ext) || !inputFormat(ext, isAudio)) {
    throw new Error('Choose a supported local file.')
  }
  if (isAudio && !project) throw new Error('Add an image or video first.')
  if (isAudio && project.meta.audioIndex !== undefined) throw new Error('The original video audio is already selected.')
  const dir = await mkdtemp(join(tmpdir(), 'sound-sticker-'))
  const path = join(dir, 'source.' + ext)
  try {
    await writeUpload(req, path, isAudio ? 25_000_000 : 100_000_000)
    const meta = await inspect(path, ext, isAudio)
    if (isAudio) {
      if (project.sidecar) await rm(project.sidecar.dir, { recursive: true, force: true })
      project.sidecar = { dir, path, ext, meta }
      project.media = null
    } else {
      const { center, poster } = await analyze(path, ext, meta)
      await discard()
      project = { dir, source: { path, ext }, meta, center, poster }
    }
    confirmation = null
  } catch (error) {
    await rm(dir, { recursive: true, force: true })
    throw error
  }
}

async function discard() {
  if (!project) return
  if (project.sidecar) await rm(project.sidecar.dir, { recursive: true, force: true })
  await rm(project.dir, { recursive: true, force: true })
  project = confirmation = null
}

function secureMatch(received, expected) {
  return typeof received === 'string' && received.length === expected.length &&
    Buffer.byteLength(received) === Buffer.byteLength(expected) &&
    timingSafeEqual(Buffer.from(received), Buffer.from(expected))
}

async function change(path, req, res) {
  switch (path) {
    case '/api/source':
    case '/api/audio':
      await fileUpload(req, path === '/api/audio')
      break
    case '/api/clear':
      await discard()
      break
    case '/api/focus': {
      if (!project) throw new Error('Add a source first.')
      const options = await json(req)
      const { start, seconds } = editSettings(project.meta, options)
      const { center, poster } = await analyze(project.source.path, project.source.ext, project.meta, start, seconds)
      Object.assign(project, { center, poster })
      break
    }
    case '/api/render': {
      if (!project) throw new Error('Add a source first.')
      const options = await json(req)
      project.media = confirmation = null
      const rendered = await convert(project.source, project.meta, project.sidecar, options, project.dir)
      project.media = { ...rendered, id: randomBytes(16).toString('hex'), settings: options }
      break
    }
    case '/api/connect':
      confirmation = null
      await wa.connect()
      break
    case '/api/link-with-number': {
      if (!android) return send(res, 404, { error: 'Unknown request.' })
      const { phone } = await json(req)
      confirmation = null
      await wa.connect({ phone: pairingNumber(phone) })
      break
    }
    case '/api/disconnect':
      confirmation = null
      await wa.disconnect()
      break
    case '/api/delete-session':
      confirmation = null
      await wa.deleteSession()
      break
    case '/api/confirm': {
      const { previewId } = await json(req)
      if (wa.phase !== 'connected' || !project?.media) throw new Error('Connect WhatsApp and render a sticker first.')
      if (previewId !== project.media.id) throw new Error('The preview has changed. Reload the studio before sending.')
      confirmation = {
        nonce: randomBytes(32).toString('hex'), expires: Date.now() + 60_000,
        media: project.media, generation: wa.generation
      }
      return send(res, 200, { nonce: confirmation.nonce })
    }
    case '/api/send': {
      const body = await json(req)
      if (body.confirmed !== true || !confirmation || !secureMatch(body.nonce, confirmation.nonce) ||
          Date.now() > confirmation.expires || confirmation.media !== project?.media ||
          confirmation.generation !== wa.generation) throw new Error('Open a fresh confirmation for this sticker.')
      const approved = confirmation
      confirmation = null
      try {
        await wa.send(approved.media, approved.generation)
      } catch (error) {
        if (error instanceof SendError) throw error
        throw new Error('WhatsApp did not complete the send. Check Message Yourself before trying again.')
      }
      return send(res, 200, { acknowledged: true })
    }
    default:
      return send(res, 404, { error: 'Unknown request.' })
  }
  send(res, 200, { project: view(), whatsapp: wa.status() })
}

const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
  const expectedHost = host + ':' + port
  const path = req.url
  // Chrome can mark a navigation launched by the Termux app as cross-site.
  const androidEntry = android && req.method === 'GET' && path === '/' &&
    req.headers['sec-fetch-mode'] === 'navigate' && req.headers['sec-fetch-dest'] === 'document'
  if (req.socket.remoteAddress !== host || req.headers.host !== expectedHost ||
      (req.headers.origin && req.headers.origin !== origin) ||
      (req.headers['sec-fetch-site'] === 'cross-site' && !androidEntry)) {
    return send(res, 403, { error: 'Local requests only.' })
  }
  let locked = false
  try {
    if (req.method === 'GET' && Object.hasOwn(staticFiles, path)) {
      const [filename, mime] = staticFiles[path]
      return send(res, 200, await readFile(join(root, 'public', filename)), mime)
    }
    if (req.method === 'GET' && path === '/api/health') return send(res, 200, { app: 'sound-sticker-studio' })
    if (req.method === 'GET' && path === '/api/bootstrap') {
      if (android && !secureMatch(req.headers['x-studio-token'], token)) {
        return send(res, 403, { error: 'Open Studio from the Android launcher.' })
      }
      return send(res, 200, { token, project: view(), whatsapp: wa.status(), android })
    }
    if (!secureMatch(req.headers['x-studio-token'], token)) return send(res, 403, { error: 'Reload the studio page.' })
    if (req.method === 'GET') {
      if (path === '/api/status') return send(res, 200, wa.status())
      if (path === '/api/poster' && project?.poster) return send(res, 200, project.poster, 'image/jpeg')
      if (path === '/api/sticker' && project?.media) return send(res, 200, project.media.sticker, 'image/webp')
      if (path === '/api/sound' && project?.media) return send(res, 200, project.media.audio, 'audio/ogg')
      return send(res, 404, { error: 'Preview is unavailable.' })
    }
    if (req.method !== 'POST' || req.headers.origin !== origin) return send(res, 403, { error: 'Use the studio page.' })
    if (working || shuttingDown) return send(res, 409, { error: 'Wait for the current action to finish.' })
    locked = working = true
    await change(path, req, res)
  } catch (error) {
    const message = error instanceof SyntaxError ? 'The request data is invalid.' :
      (error.code ? 'The studio could not complete the request. Check local storage and permissions.' : error.message)
    if (!res.headersSent) send(res, 400, { error: message || 'The request failed.' })
  } finally {
    if (locked) working = false
  }
})
server.requestTimeout = 120_000

async function shutdown() {
  if (shuttingDown) return
  shuttingDown = true
  server.close()
  while (working) await new Promise(resolveWait => setTimeout(resolveWait, 100))
  await Promise.allSettled([discard(), wa.disconnect()])
}
function openStudio() {
  if (android) {
    execFile('termux-open-url', [openUrl], error => {
      if (error) console.log('Open ' + openUrl + ' in your Android browser.')
    })
    return
  }
  if (process.platform === 'win32') {
    execFile(join(process.env.SystemRoot || 'C:\\Windows', 'explorer.exe'), [origin], { windowsHide: true }, () => {})
  }
  if (process.platform === 'darwin') execFile('/usr/bin/open', [origin], () => {})
}

export async function startStudio({ reuse = false } = {}) {
  try {
    await new Promise((ready, failure) => {
      server.once('error', failure)
      server.listen(port, host, () => {
        server.off('error', failure)
        ready()
      })
    })
    return { origin, close: shutdown }
  } catch (error) {
    if (error.code !== 'EADDRINUSE') throw new Error('The local Studio server could not start.')
    if (reuse) {
      const current = await fetch(origin + '/api/health', { signal: AbortSignal.timeout(1500) })
        .then(response => response.ok ? response.json() : null).catch(() => null)
      if (current?.app === 'sound-sticker-studio') return { origin }
    }
    throw new Error('The Studio port is already in use. Close the other local server and open Studio again.')
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const open = process.argv.includes('--open')
  try {
    const studio = await startStudio({ reuse: open && !android })
    if (studio.close) {
      process.on('SIGINT', studio.close)
      process.on('SIGTERM', studio.close)
      console.log('Sound Sticker Studio is running at ' + (open ? studio.origin : openUrl))
      if (process.argv.includes('--app')) void wa.reconnectSaved().catch(() => {})
    }
    if (open) openStudio()
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
