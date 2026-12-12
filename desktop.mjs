import { app, BrowserWindow, dialog, Menu, session } from 'electron'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setupFfmpeg } from './ffmpeg-setup.mjs'
import { startStudio } from './server.mjs'
import { makeNativeMessage, validateNative } from './whatsapp.mjs'

const logo = fileURLToPath(new URL('./public/studio-icon-512.png', import.meta.url))
const smoke = process.argv.includes('--desktop-smoke')
let window
let studio
let quitting = false

function showStatus(window, headline, description) {
  const markup = '<!doctype html><html lang="en"><meta charset="utf-8"><title>Sound Sticker Studio</title>' +
    '<style>body{margin:0;display:grid;place-items:center;min-height:100vh;background:#0e1613;color:#effff7;' +
    'font:16px system-ui}main{max-width:28rem;padding:2rem}h1{font-size:2rem;margin-bottom:.55rem}' +
    'p{color:#a5c1b2;line-height:1.5}i{display:block;width:3rem;height:4px;border-radius:2px;background:#baf3a7}</style>' +
    '<main><i></i><h1>' + headline + '</h1><p>' + description + '</p></main></html>'
  return window.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(markup))
}

function makeWindow() {
  const view = new BrowserWindow({
    title: 'Sound Sticker Studio',
    width: 1160,
    height: 800,
    minWidth: 370,
    minHeight: 520,
    icon: logo,
    backgroundColor: '#0e1613',
    show: !smoke,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true }
  })
  view.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  const restrict = event => {
    if (!studio || new URL(event.url).origin !== studio.origin) event.preventDefault()
  }
  view.webContents.on('will-navigate', restrict)
  view.webContents.on('will-redirect', restrict)
  view.on('closed', () => { if (window === view) window = null })
  return view
}

async function openWindow() {
  if (window) {
    if (window.isMinimized()) window.restore()
    window.focus()
    return
  }

  window = makeWindow()
  if (!studio) {
    const pending = window
    await showStatus(pending, 'Opening Studio', 'Starting the local editor. This window will update when it is ready.')
    await setupFfmpeg(join(app.getPath('userData'), 'runtime'), () => {
      if (!pending.isDestroyed()) void showStatus(pending, 'Setting up Studio',
        'Downloading the video tools for this computer. This is needed once. Keep this window open.').catch(() => {})
    })
    studio = await startStudio({ reuse: !smoke })
  }

  if (!window) return
  await window.loadURL(studio.origin)
  if (smoke) {
    const fixture = (await readFile(process.env.STUDIO_DESKTOP_FIXTURE)).toString('base64')
    await window.webContents.executeJavaScript(`(async () => {
      const byId = id => document.getElementById(id)
      const until = async (condition, label) => {
        for (let attempt = 0; attempt < 100; attempt++) {
          if (condition()) return
          await new Promise(resolve => setTimeout(resolve, 200))
        }
        throw new Error(label + ': ' + byId('notice')?.textContent)
      }
      if (typeof require !== 'undefined' || document.querySelectorAll('.crop-handle').length !== 4) {
        throw new Error('The packaged editor did not load securely or is missing crop handles.')
      }
      await until(() => !byId('browse').disabled, 'Studio did not start')
      const files = new DataTransfer()
      const bytes = Uint8Array.from(atob(${JSON.stringify(fixture)}), char => char.charCodeAt(0))
      files.items.add(new File([bytes], 'preview.mp4', { type: 'video/mp4' }))
      byId('source-file').files = files.files
      byId('source-file').dispatchEvent(new Event('change', { bubbles: true }))
      await until(() => !byId('render').disabled, 'Studio did not load the video')
      const handle = document.querySelector('.crop-handle')
      if (getComputedStyle(handle).width !== '27px' || getComputedStyle(handle, '::after').width !== '5px') {
        throw new Error('Crop handle size or touch area is incorrect.')
      }
      byId('zoom').value = '1.5'
      byId('zoom').dispatchEvent(new Event('input', { bubbles: true }))
      byId('render').click()
      await until(() => !byId('sticker').hidden && byId('sticker').naturalWidth === 512 &&
        !byId('sound').hidden && byId('notice').textContent === 'Preview ready.', 'Rendered preview was not displayed')
      if (!byId('send').disabled) throw new Error('Sending must stay disabled with WhatsApp offline.')
    })()`)
    const { proto } = await import('@whiskeysockets/baileys')
    validateNative(proto, makeNativeMessage({ width: 512 }, { seconds: 1 }))
    await studio.close()
    console.log('Desktop window, local server and native WhatsApp codec verified.')
    app.exit(0)
  }
}

function fail(error) {
  if (smoke) {
    console.error(error.message)
    app.exit(1)
  } else {
    dialog.showErrorBox('Could not open Sound Sticker Studio', error.message)
    app.quit()
  }
}

app.commandLine.appendSwitch('disable-background-networking')
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => { if (app.isReady()) void openWindow().catch(fail) })
  app.on('activate', () => { if (studio) void openWindow().catch(fail) })
  app.on('window-all-closed', () => { if (!smoke) app.quit() })
  app.on('before-quit', event => {
    if (quitting || !studio?.close) return
    event.preventDefault()
    quitting = true
    void studio.close().finally(() => app.quit())
  })
  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
    session.defaultSession.setPermissionCheckHandler(() => false)
    Menu.setApplicationMenu(process.platform === 'darwin' ?
      Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null)
    return openWindow()
  }).catch(fail)
}
