import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { access, mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setupFfmpeg } from './ffmpeg-setup.mjs'

const root = dirname(fileURLToPath(import.meta.url))
const runtime = join(root, '.runtime')
const win = process.platform === 'win32'
const android = process.argv.includes('--android')
// Termux can run Node through Android's linker, which can become process.execPath.
const node = android ? 'node' : process.execPath
const exists = path => access(path).then(() => true, () => false)

function foreground(file, args, cwd = root) {
  return new Promise((resolveExit, reject) => {
    const child = spawn(file, args, { cwd, stdio: 'inherit', windowsHide: true })
    child.on('error', reject)
    child.on('exit', (code, signal) => {
      if (code === 0 || signal === 'SIGINT') resolveExit()
      else reject(new Error('Studio command exited with code ' + (code ?? signal) + '.'))
    })
  })
}

async function setupPackages() {
  const lock = await readFile(join(root, 'package-lock.json'))
  const checksum = createHash('sha256').update(lock).digest('hex')
  const marker = join(runtime, 'lock-sha256')
  const installed = join(root, 'node_modules', '@whiskeysockets', 'baileys', 'package.json')
  if (await exists(installed) && await readFile(marker, 'utf8').catch(() => '') === checksum) return
  const args = ['ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund',
    '--registry=https://registry.npmjs.org', '--cache=' + join(runtime, 'npm-cache')]
  console.log('Installing the locked Studio dependencies with package scripts disabled.')
  if (android) {
    await foreground('npm', args)
    await writeFile(marker, checksum)
    return
  }
  const npm = resolve(dirname(process.execPath), win ?
    'node_modules/npm/bin/npm-cli.js' : '../lib/node_modules/npm/bin/npm-cli.js')
  if (!(await exists(npm))) throw new Error('The selected Node.js install is missing npm.')
  await foreground(process.execPath, [npm, ...args])
  await writeFile(marker, checksum)
}

try {
  await mkdir(runtime, { recursive: true })
  await setupFfmpeg(runtime, () => console.log('Setting up FFmpeg for Studio. This is needed once.'))
  await setupPackages()
  if (process.argv.includes('--test')) await foreground(node, ['--test'])
  else if (!process.argv.includes('--setup-only')) {
    await foreground(node, [join(root, 'server.mjs'), '--open', ...(android ? ['--android'] : [])])
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
