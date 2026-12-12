import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises'
import { get } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { promisify } from 'node:util'
import { EventEmitter } from 'node:events'
import { proto, prepareWAMessageMedia, generateMessageIDV2, getBinaryNodeChild } from '@whiskeysockets/baileys'
import { analyze, convert, findTools, inspect } from '../media.mjs'
import { BYTE_LIMIT, digest, validateSticker } from '../webp.mjs'
import { makeNativeMessage, pairingNumber, relaySticker, selfJid, validateNative, WhatsApp } from '../whatsapp.mjs'

const run = promisify(execFile)

test('native protobuf carries one sound sticker with nested audio, including own-device sync', () => {
  const native = makeNativeMessage({ width: 512, height: 512, isAnimated: true }, {
    mimetype: 'audio/ogg; codecs=opus', seconds: 2, ptt: false
  })
  assert.equal(native.stickerMessage.width, 512)
  const wire = validateNative(proto, native)
  assert.deepEqual([...wire.slice(0, 2)], [0xb2, 0x08])
  const decoded = proto.Message.decode(wire)
  assert.equal(decoded.stickerMessage, null)
  assert.equal(decoded.audioMessage, null)
  assert.equal(decoded.audioStickerMessage.message.stickerMessage.audioMessage.seconds, 2)
  assert.throws(() => validateNative(proto, { ...native, stickerMessage: { width: 512 } }))
})

test('only account-owned personal JID shapes can be used', () => {
  assert.equal(selfJid('10001:4@s.whatsapp.net'), '10001@s.whatsapp.net')
  assert.equal(selfJid('10001_1:4@lid'), '10001@lid')
  for (const value of ['', null, '10001@g.us', '10001@newsletter', 'status@broadcast', '10001@lid.example']) {
    assert.equal(selfJid(value), undefined)
  }
})

test('pairing normalizes Indonesian mobile numbers and international formatting', () => {
  assert.equal(pairingNumber(' +6281234567890 '), '6281234567890')
  assert.equal(pairingNumber('6281234567890'), '6281234567890')
  assert.equal(pairingNumber('0812-3456-7890'), '6281234567890')
  assert.equal(pairingNumber('81234567890'), '6281234567890')
  assert.equal(pairingNumber('0062 (812) 3456 7890'), '6281234567890')
  assert.equal(pairingNumber('+1 (202) 555-0100'), '12025550100')
  for (const value of ['02123456', '6281234567890@s.whatsapp.net', 6281234567890, null]) {
    assert.throws(() => pairingNumber(value), /valid phone number/)
  }
})

test('app startup reconnects only when it has credentials from a linked device', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'studio-saved-auth-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const wa = new WhatsApp(dir)
  let reconnects = 0
  wa.connect = async () => { reconnects++ }
  await wa.reconnectSaved()
  await writeFile(join(dir, 'creds.json'), JSON.stringify({ me: { id: '10000@s.whatsapp.net' } }))
  await wa.reconnectSaved()
  assert.equal(reconnects, 0)
  await writeFile(join(dir, 'creds.json'), JSON.stringify({ registered: true, me: { id: '10000:4@s.whatsapp.net' } }))
  await wa.reconnectSaved()
  assert.equal(reconnects, 1)
})

test('relay supplies a message ID and waits for the matching server ack', async () => {
  const events = new EventEmitter()
  const jid = '10000@s.whatsapp.net'
  const native = makeNativeMessage({ width: 512 }, { seconds: 2 })
  const wa = { generateMessageIDV2, getBinaryNodeChild }
  const makeSocket = status => ({
    waitForMessage: messageId => once(events, messageId).then(([ack]) => ack),
    async relayMessage(destination, message, { messageId }) {
      assert.equal(destination, jid)
      assert.ok(messageId)
      validateNative(proto, message, jid)
      events.emit(messageId, { tag: 'ack', attrs: { class: 'message', id: messageId, error: status } })
    }
  })
  await relaySticker(makeSocket(undefined), wa, jid, native)
  await assert.rejects(relaySticker(makeSocket('479'), wa, jid, native), /rejected.*479/)
})

const testPort = '48762'
const studio = 'http://127.0.0.1:' + testPort
test('local HTTP workflow protects sending and renders without WhatsApp', { timeout: 120_000 }, async t => {
  const dir = await mkdtemp(join(tmpdir(), 'studio-fixtures-'))
  const [ffmpeg] = await findTools()
  const ff = args => run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { timeout: 20_000 })
  const source = join(dir, 'example.mp4')
  const server = execFile(process.execPath, ['server.mjs', '--android'], {
    windowsHide: true, env: { ...process.env, STUDIO_TEST_PORT: testPort }
  })
  t.after(async () => {
    if (server.exitCode === null && server.signalCode === null) {
      const exit = once(server, 'exit')
      server.kill()
      await exit
    }
    await rm(dir, { recursive: true, force: true })
  })
  const [startup] = await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(() => { throw new Error('The test server could not claim local port 48762.') })
  ])
  const launchToken = /#([0-9a-f]{64})/.exec(String(startup))?.[1]
  assert.ok(launchToken, 'Android startup should provide a private launch URL')
  const navigation = { 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Mode': 'navigate', 'Sec-Fetch-Dest': 'document' }
  const status = (path, headers) => new Promise((resolve, reject) => {
    get(studio + path, { headers }, response => {
      response.resume()
      resolve(response.statusCode)
    }).on('error', reject)
  })
  assert.equal(await status('/', navigation), 200)
  assert.equal(await status('/', { ...navigation, Host: 'example.invalid' }), 403)
  assert.equal(await status('/', { ...navigation, Origin: 'https://example.invalid' }), 403)
  assert.equal(await status('/', { ...navigation, 'Sec-Fetch-Dest': 'iframe' }), 403)
  assert.equal(await status('/api/bootstrap', { ...navigation, 'X-Studio-Token': launchToken }), 403)
  assert.equal((await fetch(studio + '/api/bootstrap')).status, 403)
  const bootstrap = await (await fetch(studio + '/api/bootstrap', { headers: { 'X-Studio-Token': launchToken } })).json()
  assert.equal(bootstrap.whatsapp.phase, 'offline')
  assert.equal(bootstrap.whatsapp.code, null)
  assert.equal(bootstrap.android, true)
  assert.ok(bootstrap.token)
  assert.match(await (await fetch(studio)).text(), /Sound Sticker Studio/)
  const manifest = await fetch(studio + '/manifest.webmanifest')
  assert.match(manifest.headers.get('content-type'), /application\/manifest\+json/)
  assert.equal((await manifest.json()).display, 'standalone')
  assert.equal((await fetch(studio + '/studio-icon-512.png')).headers.get('content-type'), 'image/png')
  assert.equal((await fetch(studio + '/api/status')).status, 403)
  const local = { 'X-Studio-Token': bootstrap.token }
  const post = (name, data, origin = studio) => fetch(studio + '/api/' + name, {
    method: 'POST', headers: { ...local, Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  })
  assert.equal((await post('connect', {}, 'https://example.invalid')).status, 403)
  assert.equal((await post('link-with-number', { phone: '+6281234567890' }, 'https://example.invalid')).status, 403)
  const invalidPhone = await post('link-with-number', { phone: '02-invalid' })
  assert.equal(invalidPhone.status, 400)
  assert.match((await invalidPhone.json()).error, /valid phone number/)
  assert.deepEqual(await (await fetch(studio + '/api/status', { headers: local })).json(), bootstrap.whatsapp)
  assert.equal((await post('send', { confirmed: true, nonce: 'fake' })).status, 400)
  assert.equal((await (await post('disconnect', {})).json()).whatsapp.phase, 'offline')
  const attachment = process.env.STUDIO_TEST_VIDEO
  await ff(['-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=25:duration=2',
    '-f', 'lavfi', '-i', 'sine=frequency=770:sample_rate=44100:duration=2',
    '-c:v', 'libx264', '-c:a', 'aac', source])
  const sample = attachment || source
  const upload = await fetch(studio + '/api/source', {
    method: 'POST', headers: { ...local, Origin: studio, 'X-Studio-Extension': 'mp4' },
    body: await readFile(sample)
  })
  assert.equal(upload.status, 200)
  const input = (await upload.json()).project
  assert.ok(input.meta.audioIndex !== undefined)
  assert.equal((await fetch(studio + '/api/poster', { headers: local })).headers.get('content-type'), 'image/jpeg')
  const result = await post('render', {
    ...input.center, start: attachment ? 0 : 0.25, seconds: attachment ? 10 : 1.25, zoom: 0.8
  })
  assert.equal(result.status, 200, await result.clone().text())
  const data = (await result.json()).project.ready
  assert.ok(data.frames > 1)
  const [sticker, audio] = await Promise.all(['sticker', 'sound'].map(async name =>
    Buffer.from(await (await fetch(studio + '/api/' + name, { headers: local })).arrayBuffer())))
  assert.equal(validateSticker(sticker, audio).frames, data.frames)
  assert.ok(sticker.length < BYTE_LIMIT && audio.length < BYTE_LIMIT)

  const uploads = []
  const uploadMock = async (stream, options) => {
    let length = 0
    for await (const chunk of stream) length += chunk.length
    uploads.push({ length, type: options.mediaType })
    return { mediaUrl: 'https://example.invalid/media', directPath: '/media' }
  }
  const { stickerMessage } = await prepareWAMessageMedia({ sticker }, { upload: uploadMock })
  const { audioMessage } = await prepareWAMessageMedia(
    { audio, mimetype: 'audio/ogg; codecs=opus', ptt: false, seconds: Math.ceil(data.seconds) },
    { upload: uploadMock }
  )
  assert.deepEqual(uploads.map(item => item.type), ['sticker', 'audio'])
  assert.ok(uploads.every(item => item.length > 0))
  assert.ok(Buffer.from(stickerMessage.fileSha256).equals(digest(sticker)))
  assert.ok(Buffer.from(audioMessage.fileSha256).equals(digest(audio)))
  validateNative(proto, makeNativeMessage(stickerMessage, audioMessage))
  assert.equal((await post('confirm', {})).status, 400)
  assert.equal((await post('clear', {})).status, 200)
  assert.equal((await fetch(studio + '/api/sticker', { headers: local })).status, 404)

  const sidecarPath = join(dir, 'tone.wav')
  await ff(['-f', 'lavfi', '-i', 'sine=frequency=440:duration=0.65', sidecarPath])
  const sidecar = { path: sidecarPath, ext: 'wav', meta: await inspect(sidecarPath, 'wav', true) }
  for (const [ext, args, useAudio] of [
    ['mov', ['-c', 'copy'], true],
    ['webm', ['-c:v', 'libvpx-vp9', '-c:a', 'libopus'], true],
    ['gif', ['-t', '0.9', '-an', '-vf', 'fps=10'], false],
    ['png', ['-frames:v', '1', '-update', '1'], false],
    ['jpg', ['-frames:v', '1', '-update', '1'], false],
    ['webp', ['-frames:v', '1', '-c:v', 'libwebp'], false],
    ['bmp', ['-frames:v', '1', '-update', '1'], false]
  ]) {
    const path = join(dir, 'source.' + ext)
    await ff(['-i', source, ...args, path])
    const meta = await inspect(path, ext)
    const { center, poster } = await analyze(path, ext, meta)
    assert.ok(poster.length > 0, ext)
    assert.equal(meta.audioIndex !== undefined, useAudio, ext)
    const output = await convert({ path, ext }, meta, sidecar,
      { ...center, start: 0, seconds: 0.6, zoom: 0.9 }, dir)
    assert.equal(validateSticker(output.sticker, output.audio).frames, output.frames)
    assert.equal(output.frames === 1, meta.staticImage, ext)
  }
})
