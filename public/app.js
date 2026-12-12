const byId = id => document.getElementById(id)
const source = byId('source-file')
const audioFile = byId('audio-file')
const poster = byId('poster')
const sound = byId('sound')
const sticker = byId('sticker')
const modal = byId('confirmation')
const cropFrame = byId('frame')
const qrDialog = byId('qr-dialog')
const editInputs = ['x', 'y', 'zoom', 'start', 'end'].map(byId)
let token
let android = false
let project
let whatsapp = { phase: 'offline' }
let busy = false
let dirty = false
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
  for (const id of ['connect', 'disconnect', 'delete', 'browse', 'replace', 'clear', 'focus', 'phone-number', 'request-code']) {
    byId(id).disabled = busy || !token
  }
  for (const field of editInputs) field.disabled = busy || (field.id === 'start' && Boolean(project?.meta.staticImage))
  audioFile.disabled = busy
  byId('render').disabled = busy || !project || (project.meta.audioIndex === undefined && !project.sidecar)
  byId('send').disabled = busy || !online || !project?.ready || dirty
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

function showPreview(ready) {
  byId('preview-empty').hidden = Boolean(ready)
  byId('preview-empty').textContent = dirty ? 'Render again to preview your changes.' : 'Your sticker preview will appear here.'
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
  const [image, audio] = await Promise.all(['sticker', 'sound'].map(async path => (await request(path)).blob()))
  setBlob(sticker, image)
  setBlob(sound, audio)
  showPreview(project.ready)
}

function settings() {
  const start = byId('start').valueAsNumber
  return {
    start, seconds: Math.round((byId('end').valueAsNumber - start) * 1000) / 1000,
    x: byId('x').valueAsNumber, y: byId('y').valueAsNumber,
    zoom: 1 / byId('zoom').valueAsNumber
  }
}

function updateCrop() {
  if (!project) return
  const { width, height } = project.meta
  const { x, y, zoom, seconds } = settings()
  const size = Math.max(2, Math.floor(Math.min(width, height) * zoom / 2) * 2)
  const position = (focus, edge) => Math.max(0, Math.min(edge - size, Math.round((focus * edge - size / 2) / 2) * 2))
  const box = byId('crop-box').style
  box.left = (position(x, width) / width * 100) + '%'
  box.top = (position(y, height) / height * 100) + '%'
  box.width = (size / width * 100) + '%'
  box.height = (size / height * 100) + '%'
  byId('length').textContent = Number.isFinite(seconds) ? seconds.toFixed(2) + ' s / 10 s max' : ''
}

function edited() {
  dirty = true
  updateCrop()
  showPreview(null)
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

for (const id of ['browse', 'replace']) byId(id).onclick = () => source.click()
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
for (const field of editInputs) field.addEventListener('input', edited)
const positionCrop = event => {
  const rect = cropFrame.getBoundingClientRect()
  byId('x').value = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))
  byId('y').value = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height))
  edited()
}
cropFrame.onpointerdown = event => {
  if (busy || !project) return
  cropFrame.setPointerCapture(event.pointerId)
  positionCrop(event)
}
cropFrame.onpointermove = event => {
  if (!busy && cropFrame.hasPointerCapture(event.pointerId)) positionCrop(event)
}
byId('focus').onclick = () => void task('Finding the subject in the selected clip…', async () => {
  project = (await post('focus', settings())).project
  byId('x').value = project.center.x
  byId('y').value = project.center.y
  setBlob(poster, await (await request('poster')).blob())
  edited()
  notice('')
})
byId('render').onclick = () => void task('Rendering on this device…', async () => {
  dirty = true
  showPreview(null)
  project = (await post('render', settings())).project
  await loadPreview()
  dirty = false
  notice('Preview ready.')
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
    field.value = ''
    updateWhatsApp((await post('link-with-number', { phone })).whatsapp)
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
      byId('connect').textContent = 'Connect with QR or saved session'
    }
    project = data.project
    updateWhatsApp(data.whatsapp)
    await showEditor(true)
    if (project?.ready) await loadPreview()
  } catch (error) {
    notice(error.message, true)
  } finally {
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
void boot()
