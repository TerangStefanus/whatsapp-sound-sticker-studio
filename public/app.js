import { recognizeShare } from './share.mjs'

const byId = id => document.getElementById(id)
const source = byId('source-file')
const audioFile = byId('audio-file')
const poster = byId('poster')
const sound = byId('sound')
const sticker = byId('sticker')
const modal = byId('confirmation')
const cropFrame = byId('frame')
const cropBox = byId('crop-box')
const qrDialog = byId('qr-dialog')
const editInputs = ['x', 'y', 'zoom', 'start', 'end'].map(byId)
let token
let android = false
let project
let whatsapp = { phase: 'offline' }
let busy = false
let dirty = false
let visiblePreview
let editKey
let cropGesture
let revision = 0
let confirmAction
let installPrompt
const installButton = byId('install')
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault()
  if (android) return
  installPrompt = event
  installButton.hidden = false
})
window.addEventListener('appinstalled', () => {
  installPrompt = null
  installButton.hidden = true
})
installButton.onclick = async () => {
  if (!installPrompt) return
  const prompt = installPrompt
  installPrompt = null
  installButton.hidden = true
  await prompt.prompt()
}

async function request(path, options = {}) {
  const headers = { ...options.headers }
  if (token) headers['X-Studio-Token'] = token
  const response = await fetch('/api/' + path, { ...options, headers, cache: 'no-store' })
  if (!response.ok) {
    const error = await response.json().catch(() => ({}))
    throw new Error(error.error || 'The studio is unavailable.')
  }
  return response
}

async function post(path, data = {}) {
  return (await request(path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
  })).json()
}

function notice(message, error = false) {
  const element = byId('notice')
  element.textContent = message
  element.dataset.error = String(error)
}

async function task(message, run) {
  if (busy) return
  busy = true
  cropGesture = undefined
  revision++
  notice(message)
  buttons()
  try {
    await run()
  } catch (error) {
    notice(error.message, true)
  } finally {
    busy = false
    revision++
    buttons()
  }
}

function buttons() {
  const online = whatsapp.phase === 'connected'
  const active = ['connecting', 'qr', 'requesting-code', 'code', 'pairing', 'connected'].includes(whatsapp.phase)
  byId('connect').hidden = active
  byId('link-number').hidden = !android || active
  byId('disconnect').hidden = !active
  for (const id of ['connect', 'disconnect', 'delete', 'browse', 'replace', 'clear', 'focus', 'phone-number', 'request-code', 'share-browse']) {
    byId(id).disabled = busy || !token
  }
  for (const field of editInputs) field.disabled = busy || (field.id === 'start' && Boolean(project?.meta.staticImage))
  audioFile.disabled = busy
  byId('render').disabled = busy || !project || (project.meta.audioIndex === undefined && !project.sidecar)
  byId('send').disabled = busy || !online || !visiblePreview || visiblePreview !== project?.ready?.id || dirty
}

function updateWhatsApp(status) {
  whatsapp = status
  const badge = byId('connection')
  const label = {
    offline: 'Offline', connecting: 'Connecting', connected: 'Connected',
    qr: 'Scan QR', 'requesting-code': 'Getting code', code: 'Enter code', pairing: 'Finishing link',
    error: 'Connection error', 'signed-out': 'Signed out'
  }
  badge.dataset.phase = status.phase
  badge.lastElementChild.textContent = label[status.phase] || 'Offline'
  byId('account-detail').textContent = {
    connected: 'Recipient locked to your Message Yourself chat.',
    qr: 'Scan the QR code to link this Studio.',
    'requesting-code': 'Requesting a linking code from WhatsApp.',
    code: 'Enter this code in WhatsApp. Keep Studio running while you switch apps.',
    pairing: 'WhatsApp is finishing the device link.',
    offline: status.reason === 408 ? 'The link expired. Start again to get a fresh code.' : 'Connect to send to Message Yourself.',
    error: 'Connection failed. Check your network and try again.',
    'signed-out': 'WhatsApp rejected this link (401). Delete the local session before pairing again.'
  }[status.phase] || 'Connect to send to Message Yourself.'
  byId('code-panel').hidden = status.phase !== 'code' || !status.code
  byId('link-code').textContent = status.phase === 'code' ? status.code : ''
  const hasQr = status.phase === 'qr' && Boolean(status.qr)
  byId('qr-panel').hidden = !hasQr
  for (const qr of [byId('qr'), byId('qr-large')]) {
    if (hasQr && qr.getAttribute('src') !== status.qr) qr.src = status.qr
    if (!hasQr) qr.removeAttribute('src')
  }
  if (status.phase !== 'qr' && qrDialog.open) qrDialog.close()
  buttons()
}

function setBlob(element, blob) {
  const previous = element.getAttribute('src')
  if (previous?.startsWith('blob:')) URL.revokeObjectURL(previous)
  if (blob) element.src = URL.createObjectURL(blob)
  else element.removeAttribute('src')
}

function showPreview(ready, message) {
  visiblePreview = ready?.id
  byId('preview-empty').hidden = Boolean(ready)
  byId('preview-empty').textContent = message || (dirty ? 'Render again to preview your changes.' : 'Your sticker preview will appear here.')
  for (const element of [sticker, sound, byId('result-info')]) element.hidden = !ready
  if (ready) {
    const kb = bytes => (bytes / 1000).toFixed(1) + ' KB'
    byId('result-info').textContent = (ready.milliseconds / 1000).toFixed(2) + ' s · ' +
      kb(ready.webp) + ' WebP · ' + kb(ready.audio) + ' Opus'
  } else {
    sound.pause()
    setBlob(sticker)
    setBlob(sound)
  }
}

async function loadPreview() {
  const ready = project.ready
  showPreview(null, 'Loading the rendered sticker…')
  try {
    const [image, audio] = await Promise.all(['sticker', 'sound'].map(async path => (await request(path)).blob()))
    setBlob(sticker, image)
    setBlob(sound, audio)
    await sticker.decode()
    dirty = false
    showPreview(ready)
  } catch {
    showPreview(null, 'Could not display the rendered sticker. Tap Render preview to try again.')
    throw new Error('The preview could not be displayed.')
  }
}

function settings() {
  const start = byId('start').valueAsNumber
  return {
    start, seconds: Math.round((byId('end').valueAsNumber - start) * 1000) / 1000,
    x: byId('x').valueAsNumber, y: byId('y').valueAsNumber,
    zoom: 1 / byId('zoom').valueAsNumber
  }
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

function cropGeometry() {
  const { width, height } = project.meta
  const { x, y, zoom, seconds } = settings()
  const size = Math.max(2, Math.floor(Math.min(width, height) * zoom / 2) * 2)
  const position = (focus, edge) => clamp(Math.round((focus * edge - size / 2) / 2) * 2, 0, edge - size)
  return { width, height, size, left: position(x, width), top: position(y, height), seconds }
}

function updateCrop() {
  if (!project) return
  const { width, height, size, left, top, seconds } = cropGeometry()
  const box = cropBox.style
  box.left = (left / width * 100) + '%'
  box.top = (top / height * 100) + '%'
  box.width = (size / width * 100) + '%'
  box.height = (size / height * 100) + '%'
  byId('length').textContent = Number.isFinite(seconds) ? seconds.toFixed(2) + ' s / 10 s max' : ''
}

function edited(whileBusy = false) {
  if (!project || (busy && !whileBusy)) return
  const next = JSON.stringify(settings())
  if (next === editKey) return
  editKey = next
  dirty = true
  updateCrop()
  showPreview(null)
  notice('')
  buttons()
}

async function showEditor(fresh = false, fileName) {
  byId('drop').hidden = Boolean(project)
  byId('edit').hidden = !project
  byId('clear').hidden = !project
  if (!project) {
    setBlob(poster)
    showPreview(null)
    return
  }
  if (fresh) {
    const meta = project.meta
    byId('file-name').textContent = fileName || 'Local source'
    byId('start').value = 0
    byId('end').value = meta.staticImage ? 4 : Math.min(Math.floor(meta.duration * 1000) / 1000, 10)
    byId('end').max = meta.staticImage ? 10 : meta.duration
    byId('start').max = meta.staticImage ? 0 : meta.duration - 0.2
    byId('zoom').value = 1
    byId('x').value = project.center.x
    byId('y').value = project.center.y
    if (project.ready?.settings) {
      const saved = project.ready.settings
      byId('start').value = saved.start
      byId('end').value = saved.start + saved.seconds
      byId('zoom').value = 1 / saved.zoom
      byId('x').value = saved.x
      byId('y').value = saved.y
    }
    editKey = JSON.stringify(settings())
    setBlob(poster, await (await request('poster')).blob())
  }
  const originalAudio = project.meta.audioIndex !== undefined
  byId('audio-label').hidden = originalAudio
  byId('audio-note').textContent = originalAudio ? 'Uses the original video audio.' :
    project.sidecar ? 'Uses your selected local audio file.' : 'Add a local audio file to give this source sound.'
  updateCrop()
}

function upload(file, target) {
  if (!file) return
  void task('Reading local media…', async () => {
    const response = await request(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'X-Studio-Extension': file.name.split('.').pop().toLowerCase() },
      body: file
    })
    project = (await response.json()).project
    dirty = false
    await showEditor(target === 'source', file.name)
    showPreview(null)
    notice('')
  })
}

for (const id of ['browse', 'replace', 'share-browse']) byId(id).onclick = () => source.click()
source.onchange = () => {
  upload(source.files[0], 'source')
  source.value = ''
}
audioFile.onchange = () => {
  upload(audioFile.files[0], 'audio')
  audioFile.value = ''
}
const editor = document.querySelector('.editor')
window.addEventListener('dragover', event => event.preventDefault())
window.addEventListener('drop', event => event.preventDefault())
editor.addEventListener('dragover', event => {
  if (event.dataTransfer.types.includes('Files')) editor.classList.add('dragging')
})
editor.addEventListener('dragleave', event => {
  if (!editor.contains(event.relatedTarget)) editor.classList.remove('dragging')
})
editor.addEventListener('drop', event => {
  event.preventDefault()
  editor.classList.remove('dragging')
  upload(event.dataTransfer.files[0], 'source')
})

byId('clear').onclick = () => void task('Clearing source…', async () => {
  project = (await post('clear')).project
  dirty = false
  await showEditor()
  notice('')
})
for (const field of editInputs) field.addEventListener('input', () => edited())
cropBox.onpointerdown = event => {
  if (busy || !project || cropGesture || event.button !== 0) return
  event.preventDefault()
  cropBox.setPointerCapture(event.pointerId)
  cropGesture = { id: event.pointerId, x: event.clientX, y: event.clientY,
    corner: event.target.dataset.corner, ...cropGeometry() }
}
cropBox.onpointermove = event => {
  const gesture = cropGesture
  if (busy || gesture?.id !== event.pointerId) return
  const bounds = cropFrame.getBoundingClientRect()
  if (!bounds.width || !bounds.height) return
  const { width, height, corner } = gesture
  if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 2) return
  const dx = (event.clientX - gesture.x) * width / bounds.width
  const dy = (event.clientY - gesture.y) * height / bounds.height
  let { left, top, size } = gesture
  if (corner) {
    const west = corner.endsWith('w')
    const north = corner.startsWith('n')
    const anchorX = west ? left + size : left
    const anchorY = north ? top + size : top
    const edge = Math.min(width, height)
    const maxSize = Math.min(west ? anchorX : width - anchorX, north ? anchorY : height - anchorY)
    const delta = ((west ? -dx : dx) + (north ? -dy : dy)) / 2
    byId('zoom').value = edge / clamp(size + delta, Math.min(edge / 4, maxSize), maxSize)
    size = Math.max(2, Math.floor(edge / byId('zoom').valueAsNumber / 2) * 2)
    left = west ? anchorX - size : anchorX
    top = north ? anchorY - size : anchorY
  } else {
    left = clamp(left + dx, 0, width - size)
    top = clamp(top + dy, 0, height - size)
  }
  byId('x').value = (left + size / 2) / width
  byId('y').value = (top + size / 2) / height
  edited()
}
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  cropBox.addEventListener(event, ({ pointerId }) => {
    if (cropGesture?.id === pointerId) cropGesture = undefined
  })
}
byId('focus').onclick = () => void task('Finding the subject in the selected clip…', async () => {
  project = (await post('focus', settings())).project
  byId('x').value = project.center.x
  byId('y').value = project.center.y
  setBlob(poster, await (await request('poster')).blob())
  edited(true)
  notice('')
})
byId('render').onclick = () => void task('Rendering on this device…', async () => {
  dirty = true
  const options = settings()
  editKey = JSON.stringify(options)
  showPreview(null, 'Rendering on this device…')
  try {
    project = (await post('render', options)).project
  } catch (error) {
    showPreview(null, 'Rendering failed. Tap Render preview to try again.')
    throw error
  }
  await loadPreview()
  notice('Preview ready.')
  if (window.matchMedia('(max-width: 790px)').matches) byId('preview-panel').scrollIntoView({ block: 'start' })
})
for (const id of ['connect', 'disconnect']) byId(id).onclick = () => void task('Updating WhatsApp…', async () => {
  updateWhatsApp((await post(id)).whatsapp)
  notice('')
})
byId('link-number').onsubmit = event => {
  event.preventDefault()
  void task('Getting your linking code…', async () => {
    const field = byId('phone-number')
    const phone = field.value
    updateWhatsApp((await post('link-with-number', { phone })).whatsapp)
    field.value = ''
    notice('')
  })
}

function confirm(title, explain, action, callback) {
  if (modal.open) return
  byId('confirm-title').textContent = title
  byId('confirm-text').textContent = explain
  byId('accept').textContent = action
  confirmAction = callback
  modal.showModal()
}
byId('enlarge-qr').onclick = () => qrDialog.showModal()
byId('close-qr').onclick = () => qrDialog.close()
byId('cancel').onclick = () => modal.close()
modal.addEventListener('close', () => { confirmAction = undefined })
byId('accept').onclick = () => {
  const action = confirmAction
  modal.close()
  action?.()
}
byId('delete').onclick = () => confirm(
  'Delete local session?',
  'This disconnects the studio and deletes its local WhatsApp credentials. You can also remove the device in WhatsApp Linked devices.',
  'Delete session', () => void task('Deleting local credentials…', async () => {
    updateWhatsApp((await post('delete-session')).whatsapp)
    notice('Local session deleted.')
  })
)
byId('send').onclick = () => confirm(
  'Send this sound sticker?',
  'WhatsApp will upload the previewed sticker and audio as one message to your Message Yourself chat.',
  'Send sound sticker', () => void task('Sending to Message Yourself…', async () => {
    const { nonce } = await post('confirm', { previewId: project.ready.id })
    await post('send', { nonce, confirmed: true })
    notice('WhatsApp accepted the message. Open Message Yourself and tap the sticker to check playback.')
  })
)

async function boot() {
  busy = true
  buttons()
  try {
    const launchToken = location.hash.slice(1)
    if (/^[a-f0-9]{64}$/.test(launchToken)) {
      token = launchToken
      sessionStorage.setItem('studio-android-token', token)
      history.replaceState(null, '', location.pathname + location.search)
    } else {
      token = sessionStorage.getItem('studio-android-token')
    }
    const data = await (await request('bootstrap')).json()
    token = data.token
    android = data.android === true
    if (android) {
      installButton.hidden = true
      byId('connect').textContent = 'Reconnect or link by QR'
    }
    project = data.project
    updateWhatsApp(data.whatsapp)
    await showEditor(true)
    if (project?.ready) await loadPreview()
  } catch (error) {
    notice(error.message, true)
  } finally {
    busy = false
    buttons()
  }
}
setInterval(async () => {
  if (!token || busy) return
  const before = revision
  try {
    const status = await (await request('status')).json()
    if (before === revision) updateWhatsApp(status)
  } catch {
    if (before === revision) updateWhatsApp({ phase: 'error' })
  }
}, 1500)
const startup = boot()

function showSharedLink(text) {
  const provider = recognizeShare(text)
  const messages = {
    TikTok: 'TikTok link detected. Use Save video in TikTok if the creator allows it, then choose the saved file.',
    YouTube: 'YouTube link detected. Choose a video file you have permission to use. For your own uploads, you can download it from YouTube Studio.',
    'YouTube Shorts': 'YouTube Shorts link detected. Choose a video file you have permission to use. For your own uploads, use YouTube Studio.'
  }
  byId('import-link').open = true
  byId('share-result').hidden = false
  byId('share-result').textContent = messages[provider] || 'No supported TikTok or YouTube video link found. You can choose a local video.'
  byId('share-browse').hidden = false
}

byId('share-link-form').onsubmit = event => {
  event.preventDefault()
  showSharedLink(byId('share-link').value)
}
window.addEventListener('studio-share', ({ detail }) => {
  void startup.then(() => {
    if (detail.type === 'text') showSharedLink(detail.value)
    else if (detail.type === 'progress') notice('Importing shared media…')
    else if (detail.type === 'error') notice(detail.value, true)
    else if (detail.type === 'file') {
      const { project: imported, name, audio } = detail.value
      // A local tool may have completed by the time the native transfer reports back.
      const apply = () => {
        if (busy) { setTimeout(apply, 50); return }
        void task('Opening shared media…', async () => {
          project = imported
          dirty = false
          await showEditor(!audio, name)
          showPreview(null)
          notice('Shared media imported.')
        })
      }
      apply()
    }
  })
})
