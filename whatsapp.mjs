import { mkdir, readFile, readdir, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { AUDIO_MIME } from './media.mjs'
import { digest, SIZE, validateSticker } from './webp.mjs'

const silent = { level: 'silent', child: () => silent }
for (const name of ['trace', 'debug', 'info', 'warn', 'error', 'fatal']) silent[name] = () => {}

export function selfJid(value) {
  const match = /^(\d+)(?:_\d+)?(?::\d+)?@(s\.whatsapp\.net|lid)$/.exec(value ?? '')
  return match ? match[1] + '@' + match[2] : undefined
}

export function pairingNumber(value) {
  let number = typeof value === 'string' ? value.replace(/[\s().-]/g, '') : ''
  if (/^08\d+$/.test(number)) number = '62' + number.slice(1)
  else if (/^8\d+$/.test(number)) number = '62' + number
  else number = number.replace(/^(?:\+|00)/, '')
  if (!/^[1-9]\d{6,14}$/.test(number)) throw new Error('Enter a valid phone number, for example 081234567890 or +6281234567890.')
  return number
}

function wireFields(bytes) {
  let offset = 0
  const fields = []
  const varint = () => {
    let value = 0n
    for (let shift = 0n; offset < bytes.length && shift < 70n; shift += 7n) {
      const b = bytes[offset++]
      value |= BigInt(b & 127) << shift
      if (b < 128) return value
    }
    throw new Error('Malformed protobuf varint.')
  }
  while (offset < bytes.length) {
    const tag = Number(varint())
    const kind = tag % 8
    const field = tag >>> 3
    let value
    if (kind === 0) value = varint()
    else if ([1, 2, 5].includes(kind)) {
      const size = kind === 2 ? Number(varint()) : kind === 1 ? 8 : 4
      if (offset + size > bytes.length) throw new Error('Truncated protobuf field.')
      value = bytes.subarray(offset, offset + size)
      offset += size
    } else throw new Error('Unexpected protobuf wire type.')
    fields.push({ field, kind, value })
  }
  return fields
}

function embedded(bytes, field, exclusive = false) {
  const fields = wireFields(bytes)
  const entry = fields.filter(item => item.field === field && item.kind === 2)
  if (entry.length !== 1 || (exclusive && fields.length !== 1)) throw new Error('Unexpected native sound sticker envelope.')
  return entry[0].value
}

export function makeNativeMessage(sticker, audio) {
  const stickerMessage = { ...sticker, audioMessage: audio, emojis: '🔊', premium: 0 }
  // Baileys 7.1.1 looks for stickerMessage when classifying the stanza. Its
  // protobuf encoder serializes own properties only, including inside DSM.
  const classification = Object.create(null)
  Object.defineProperty(classification, 'stickerMessage', { value: stickerMessage })
  const native = Object.create(classification)
  native.audioStickerMessage = { message: { stickerMessage } }
  return native
}

export function validateNative(proto, native, jid = '10000@s.whatsapp.net') {
  const { Message } = proto
  const direct = Message.encode(native).finish()
  const sticker = embedded(embedded(embedded(direct, 134, true), 1, true), 26, true)
  embedded(sticker, 26)
  const wrapper = { deviceSentMessage: { destinationJid: jid, message: native } }
  const dsm = Message.encode(wrapper).finish()
  const device = embedded(dsm, 31, true)
  const dsmInner = embedded(device, 2)
  const decoded = Message.decode(dsm).deviceSentMessage
  if (!Buffer.from(dsmInner).equals(Buffer.from(direct)) ||
      decoded.destinationJid !== jid ||
      !decoded.message.audioStickerMessage?.message?.stickerMessage?.audioMessage ||
      decoded.message.stickerMessage || decoded.message.audioMessage) {
    throw new Error('Baileys cannot serialize the native sound sticker safely.')
  }
  return direct
}

export async function renderPairingQr(qr, value) {
  if (!value.startsWith('https://wa.me/settings/linked_devices#')) {
    throw new Error('WhatsApp pairing format is unexpected for this Baileys version.')
  }
  return qr.toDataURL(value, { scale: 8, margin: 4, errorCorrectionLevel: 'M' })
}

export class SendError extends Error {}

export async function relaySticker(socket, wa, jid, native) {
  const messageId = wa.generateMessageIDV2(jid)
  const response = socket.waitForMessage(messageId, 15_000).then(
    node => ({ node }), () => ({ timedOut: true })
  )
  try {
    await socket.relayMessage(jid, native, { messageId })
  } catch {
    throw new SendError('Could not relay the sound sticker. Reconnect WhatsApp and check Message Yourself before trying again.')
  }
  const { node } = await response
  if (node?.tag !== 'ack' || node.attrs?.class !== 'message' || node.attrs.id !== messageId) {
    throw new SendError('WhatsApp did not confirm receipt. Check Message Yourself before trying again.')
  }
  const errorNode = wa.getBinaryNodeChild(node, 'error')
  if (node.attrs.error || errorNode) {
    const code = node.attrs.error ?? errorNode?.attrs?.code
    const suffix = /^\d{3}$/.test(code ?? '') ? ' (' + code + ')' : ''
    throw new SendError('WhatsApp rejected the sound sticker' + suffix + '.')
  }
}

export class WhatsApp {
  constructor(authDir) {
    this.authDir = authDir
    this.phase = 'offline'
    this.generation = 0
  }

  status() {
    return { phase: this.phase, qr: this.qr ?? null, code: this.code ?? null, reason: this.reason ?? null }
  }

  async reconnectSaved() {
    const saved = await readFile(join(this.authDir, 'creds.json'), 'utf8')
      .then(JSON.parse).catch(() => null)
    if ((saved?.registered || saved?.account) && selfJid(saved.me?.id)) await this.connect()
  }

  async connect({ restarting = false, phone } = {}) {
    if (this.socket || this.phase === 'connecting') return
    const generation = ++this.generation
    this.phase = 'connecting'
    this.reason = null
    try {
      const [wa, qr] = await Promise.all([import('@whiskeysockets/baileys'), import('qrcode')])
      validateNative(wa.proto, makeNativeMessage({ width: SIZE }, { seconds: 1 }))
      await mkdir(this.authDir, { recursive: true, mode: 0o700 })
      const auth = await wa.useMultiFileAuthState(this.authDir)
      if (generation !== this.generation) return
      let linkNumber = auth.state.creds.me?.id ? undefined : phone
      let requestingCode = false
      const pending = new Set()
      const save = operation => {
        if (generation !== this.generation) return Promise.resolve()
        const promise = Promise.resolve().then(operation)
        pending.add(promise)
        void promise.then(() => pending.delete(promise), () => pending.delete(promise))
        return promise
      }
      this.pending = pending
      const keys = auth.state.keys
      const knownSelf = jid => {
        const normalized = selfJid(jid)
        const me = auth.state.creds.me
        return Boolean(normalized && [selfJid(me?.id), selfJid(me?.lid)].includes(normalized))
      }
      const socket = wa.default({
        auth: { creds: auth.state.creds, keys: { ...keys, set: data => save(() => keys.set(data)) } },
        logger: silent,
        browser: wa.Browsers.windows('Chrome'),
        syncFullHistory: false,
        shouldSyncHistoryMessage: () => false,
        shouldIgnoreJid: jid => !knownSelf(jid),
        fireInitQueries: false,
        markOnlineOnConnect: false,
        emitOwnEvents: false,
        enableRecentMessageCache: false,
        enableAutoSessionRecreation: false,
        getMessage: async () => undefined,
        patchMessageBeforeSending: (message, recipients = []) => {
          if (!recipients.every(knownSelf)) throw new Error('Only account-owned devices are allowed.')
          return message
        }
      })
      this.wa = wa
      this.socket = socket
      this.creds = auth.state.creds
      socket.ev.on('creds.update', () => {
        if (phone && !auth.state.creds.account) return
        if (phone) delete auth.state.creds.pairingCode
        void save(auth.saveCreds).catch(() => {
          if (socket !== this.socket) return
          void this.disconnect().then(() => { this.phase = 'error' })
        })
      })
      socket.ev.on('connection.update', update => {
        if (socket !== this.socket) return
        if (update.qr && linkNumber && !requestingCode) {
          requestingCode = true
          this.phase = 'requesting-code'
          void socket.requestPairingCode(linkNumber).then(code => {
            linkNumber = undefined
            if (socket !== this.socket || this.phase !== 'requesting-code') return
            this.code = code
            this.phase = 'code'
          }).catch(async () => {
            linkNumber = undefined
            if (socket !== this.socket) return
            await this.disconnect()
            if (this.generation === generation + 1) this.phase = 'error'
          })
        } else if (update.qr && !requestingCode) {
          const value = update.qr
          this.qrValue = value
          this.qr = null
          this.phase = 'qr'
          void renderPairingQr(qr, value).then(image => {
            if (socket === this.socket && this.phase === 'qr' && this.qrValue === value) this.qr = image
          }).catch(() => { void this.disconnect().then(() => { this.phase = 'error' }) })
        }
        if (update.isNewLogin) {
          this.qr = this.qrValue = this.code = null
          this.phase = 'pairing'
        }
        if (update.connection === 'open') {
          this.qr = this.qrValue = this.code = null
          this.phase = this.destination() ? 'connected' : 'error'
          if (this.phase === 'error') void this.disconnect().then(() => { this.phase = 'error' })
        }
        if (update.connection === 'close') {
          const code = update.lastDisconnect?.error?.output?.statusCode
          this.socket = this.qr = this.qrValue = this.code = this.creds = null
          this.phase = 'offline'
          this.closing = (async () => {
            await Promise.allSettled(pending)
            if (generation !== this.generation || this.socket) return
            if (code === wa.DisconnectReason.restartRequired && !restarting) {
              await this.connect({ restarting: true }).catch(() => {})
            } else {
              this.phase = code === wa.DisconnectReason.loggedOut ? 'signed-out' : 'offline'
              this.reason = [401, 403, 405, 408, 411, 428, 440, 500, 503, 515].includes(code) ? code : null
            }
          })()
        }
      })
    } catch {
      if (generation === this.generation) this.phase = 'error'
      throw new Error('WhatsApp connection could not start. Check the local install and internet connection.')
    }
  }

  destination() {
    const me = this.creds?.me
    return selfJid(me?.lid) ?? selfJid(me?.id)
  }

  async disconnect() {
    this.generation++
    const socket = this.socket
    this.socket = this.qr = this.qrValue = this.code = this.creds = null
    this.phase = 'offline'
    await socket?.end(undefined)
    await this.closing
    await Promise.allSettled(this.pending ?? [])
  }

  async deleteSession() {
    await this.disconnect()
    let files
    try {
      files = await readdir(this.authDir, { withFileTypes: true })
    } catch (error) {
      if (error.code === 'ENOENT') return
      throw error
    }
    for (const file of files) {
      if (file.isFile() && /\.json(?:\.(?:bak|tmp))?$/.test(file.name)) await unlink(join(this.authDir, file.name))
    }
  }

  async send(media, generation) {
    const socket = this.socket
    const jid = this.destination()
    if (generation !== this.generation || this.phase !== 'connected' || !socket || !jid) {
      throw new Error('Connect your WhatsApp account and confirm again.')
    }
    validateSticker(media.sticker, media.audio)
    const { prepareWAMessageMedia, proto } = this.wa
    const opts = { upload: socket.waUploadToServer, logger: silent, mediaUploadTimeoutMs: 30_000 }
    let stickerMessage
    let audioMessage
    try {
      stickerMessage = (await prepareWAMessageMedia({ sticker: media.sticker, mimetype: 'image/webp' }, opts)).stickerMessage
    } catch {
      throw new SendError('WhatsApp could not upload the sticker animation. Check the internet connection and try again.')
    }
    try {
      audioMessage = (await prepareWAMessageMedia({
        audio: media.audio, mimetype: AUDIO_MIME, ptt: false, seconds: Math.ceil(media.seconds)
      }, opts)).audioMessage
    } catch {
      throw new SendError('WhatsApp could not upload the sticker audio. Check the internet connection and try again.')
    }
    for (const [message, file] of [[stickerMessage, media.sticker], [audioMessage, media.audio]]) {
      if (!message?.directPath || !message.mediaKey || !message.fileSha256 || !Buffer.from(message.fileSha256).equals(digest(file))) {
        throw new SendError('WhatsApp returned incomplete media information. Render the preview before trying again.')
      }
    }
    Object.assign(stickerMessage, { width: SIZE, height: SIZE, isAnimated: true, stickerSentTs: Date.now() })
    const native = makeNativeMessage(stickerMessage, audioMessage)
    validateNative(proto, native, jid)
    if (socket !== this.socket || generation !== this.generation || jid !== this.destination()) {
      throw new Error('The WhatsApp session changed. Confirm again after reconnecting.')
    }
    await relaySticker(socket, this.wa, jid, native)
  }
}
