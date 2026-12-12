import { packager } from '@electron/packager'
import { Buffer } from 'node:buffer'
import { execFile } from 'node:child_process'
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { setupFfmpeg } from '../ffmpeg-setup.mjs'
import { findTools } from '../media.mjs'

const run = promisify(execFile)
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'dist')
const desktopName = 'Sound Sticker Studio'
const platform = process.platform
const windows = platform === 'win32'
const version = JSON.parse(await readFile(join(root, 'package.json'))).version
const electronVersion = '45.6.1'

function windowsIcon(images) {
  const directory = Buffer.alloc(6 + images.length * 16)
  directory.writeUInt16LE(1, 2)
  directory.writeUInt16LE(images.length, 4)
  let pngOffset = directory.length
  images.forEach(({ size, png }, index) => {
    const entry = 6 + index * 16
    directory[entry] = directory[entry + 1] = size === 256 ? 0 : size
    directory.writeUInt16LE(1, entry + 4)
    directory.writeUInt16LE(32, entry + 6)
    directory.writeUInt32LE(png.length, entry + 8)
    directory.writeUInt32LE(pngOffset, entry + 12)
    pngOffset += png.length
  })
  return Buffer.concat([directory, ...images.map(({ png }) => png)])
}

function macIcon(images) {
  const types = { 16: 'icp4', 32: 'icp5', 64: 'icp6', 128: 'ic07', 256: 'ic08', 512: 'ic09' }
  const chunks = images.map(({ size, png }) => {
    const entry = Buffer.alloc(8)
    entry.write(types[size])
    entry.writeUInt32BE(entry.length + png.length, 4)
    return Buffer.concat([entry, png])
  })
  const header = Buffer.alloc(8)
  header.write('icns')
  header.writeUInt32BE(chunks.reduce((length, chunk) => length + chunk.length, 8), 4)
  return Buffer.concat([header, ...chunks])
}

async function iconFor(target) {
  const [ffmpeg] = await findTools()
  const sizes = windows ? [16, 24, 32, 48, 64, 128, 256] : [16, 32, 64, 128, 256, 512]
  const images = await Promise.all(sizes.map(async size => {
    const path = join(target, size + '.png')
    await run(ffmpeg, ['-nostdin', '-v', 'error', '-y', '-i', join(root, 'public', 'studio-icon-512.png'),
      '-vf', 'scale=' + size + ':' + size + ':flags=lanczos', '-frames:v', '1', '-threads', '1', path])
    return { size, png: await readFile(path) }
  }))
  const path = join(target, windows ? 'Studio.ico' : 'Studio.icns')
  await writeFile(path, windows ? windowsIcon(images) : macIcon(images))
  return path
}

async function packageApp() {
  if ((!windows && platform !== 'darwin') || (windows && process.arch !== 'x64')) {
    throw new Error('Build the desktop package on Windows x64 or macOS.')
  }
  if (!process.env.npm_execpath) throw new Error('Run this build with npm run package:desktop.')
  const scratch = await mkdtemp(join(tmpdir(), 'studio-desktop-build-'))
  try {
    const appDir = join(scratch, 'app')
    await mkdir(appDir)
    await mkdir(out, { recursive: true })
    for (const file of ['desktop.mjs', 'ffmpeg-setup.mjs', 'media.mjs', 'server.mjs',
      'webp.mjs', 'whatsapp.mjs', 'package.json', 'package-lock.json', 'public']) {
      await cp(join(root, file), join(appDir, file), { recursive: true })
    }
    const install = await run(process.execPath, [process.env.npm_execpath, 'ci',
      '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'], {
      cwd: appDir, timeout: 150_000, env: { ...process.env, npm_config_registry: 'https://registry.npmjs.org' }
    })
    console.log(install.stdout.trim())
    const info = JSON.parse(await readFile(join(appDir, 'package.json'), 'utf8'))
    info.main = 'desktop.mjs'
    await writeFile(join(appDir, 'package.json'), JSON.stringify(info, null, 2))
    await setupFfmpeg(join(root, '.runtime'))
    const icon = await iconFor(scratch)
    const [packagedDir] = await packager({
      dir: appDir, out, overwrite: true, prune: false, asar: false,
      name: desktopName, appBundleId: 'studio.soundsticker.desktop', appVersion: version,
      electronVersion, platform, arch: process.arch, icon,
      ...(windows ? { win32metadata: { CompanyName: 'Sound Sticker Studio', ProductName: desktopName, FileDescription: desktopName } } :
        { appCategoryType: 'public.app-category.video' })
    })
    for (const file of ['README.md', 'README.en.md']) await cp(join(root, file), join(packagedDir, file))
    const executable = windows ? join(packagedDir, desktopName + '.exe') :
      join(packagedDir, desktopName + '.app', 'Contents', 'MacOS', desktopName)
    if (!windows) {
      const bundle = join(packagedDir, desktopName + '.app')
      // Ad-hoc signing seals the modified app bundle and supports Apple Silicon.
      await run('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', bundle])
      await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', bundle])
    }
    if (process.argv.includes('--smoke')) {
      const [ffmpeg] = await findTools()
      const fixture = join(scratch, 'preview.mp4')
      await run(ffmpeg, ['-nostdin', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=160x120:rate=15:duration=2',
        '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=2', '-c:v', 'libx264', '-c:a', 'aac', fixture])
      const smoke = await run(executable, ['--desktop-smoke'], {
        cwd: packagedDir, timeout: 180_000, windowsHide: true,
        env: { ...process.env, STUDIO_TEST_PORT: '48763', STUDIO_DESKTOP_FIXTURE: fixture }
      })
      if (!smoke.stdout.includes('Desktop window, local server and native WhatsApp codec verified.')) {
        throw new Error('Desktop app exited before the editor was verified.')
      }
      console.log(smoke.stdout.trim())
    }
    console.log('Packaged ' + basename(packagedDir))
  } finally {
    await rm(scratch, { recursive: true, force: true })
  }
}

await packageApp()
