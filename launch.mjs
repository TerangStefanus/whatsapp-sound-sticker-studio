import { execFile, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { access, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { findTools } from './media.mjs'

const root = dirname(fileURLToPath(import.meta.url))
const runtime = join(root, '.runtime')
const win = process.platform === 'win32'
const ffNames = win ? ['ffmpeg.exe', 'ffprobe.exe'] : ['ffmpeg', 'ffprobe']
function macArchives(build, ffmpegSha, ffprobeSha) {
  const base = 'https://ffmpeg.martin-riedl.de/download/macos/' + build
  return [
    { url: base + '/ffmpeg.zip', sha: ffmpegSha },
    { url: base + '/ffprobe.zip', sha: ffprobeSha }
  ]
}
const ffReleases = {
  'win32-x64': [{
    url: 'https://github.com/GyanD/codexffmpeg/releases/download/9.1/ffmpeg-9.1-essentials_build.zip',
    sha: 'b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd'
  }],
  'darwin-arm64': macArchives('arm64/1795207104_9.1',
    '1f66e9a690a7f1c9e60b012379f8869c11818d1797f45b21dbb2f2564ba61ae1',
    '6ef2df5f575042923a28537ab37adf936f28bf3e7b85de23a1447ed447ec1dbd'),
  'darwin-x64': macArchives('amd64/1795212433_9.1',
    '35b3d82cccc2c1d644d49d15f5e57eb913a08ef68f798042c90eecec62c51f1e',
    '41ca7b7cba7992e33f1da3f1bf54db8ec103a4d387b1bfac3162062e8b1074ad')
}
const run = promisify(execFile)
const exists = path => access(path).then(() => true, () => false)

async function verifiedDownload(release, path) {
  const response = await fetch(release.url, { signal: AbortSignal.timeout(180_000) })
  if (!response.ok || !response.body) throw new Error('Could not download the pinned FFmpeg build.')
  await pipeline(response.body, createWriteStream(path, { flags: 'wx' }))
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  if (hash.digest('hex') !== release.sha) throw new Error('FFmpeg checksum failed.')
}

async function toolDirectory(dir, depth = 0) {
  const entries = await readdir(dir, { withFileTypes: true })
  if (ffNames.every(name => entries.some(entry => entry.name === name && entry.isFile()))) return dir
  if (depth >= 3) return null
  for (const entry of entries.filter(entry => entry.isDirectory())) {
    const found = await toolDirectory(join(dir, entry.name), depth + 1)
    if (found) return found
  }
  return null
}

async function canConvert(paths) {
  try {
    const [encoders, decoders] = await Promise.all([
      run(paths[0], ['-hide_banner', '-encoders'], { windowsHide: true }),
      run(paths[0], ['-hide_banner', '-decoders'], { windowsHide: true }),
      run(paths[1], ['-version'], { windowsHide: true })
    ])
    return ['libwebp_anim', 'libopus'].every(codec => encoders.stdout.includes(codec)) &&
      /^\s*V\S{5}\s+png\s/m.test(decoders.stdout)
  } catch {
    return false
  }
}

async function ffmpegSetup() {
  const system = await findTools()
  if (await canConvert(system)) return
  const key = process.platform + '-' + process.arch
  const releases = ffReleases[key]
  if (!releases) throw new Error('Install FFmpeg with libwebp_anim and libopus for this platform.')
  const dest = join(runtime, 'ffmpeg-9.1-' + key)
  if (!(await exists(dest))) {
    console.log('Setting up FFmpeg for Studio. This is needed once.')
    const scratch = await mkdtemp(join(runtime, 'ffmpeg-setup-'))
    try {
      const extracted = join(scratch, 'files')
      await mkdir(extracted)
      for (const release of releases) {
        const archive = join(scratch, basename(release.url))
        await verifiedDownload(release, archive)
        await run(win ? 'tar.exe' : '/usr/bin/tar', ['-xf', archive, '-C', extracted], { windowsHide: true })
      }
      const tools = await toolDirectory(extracted)
      if (!tools || !(await canConvert(ffNames.map(name => join(tools, name))))) {
        throw new Error('This FFmpeg build is missing PNG, animated WebP, or Opus support.')
      }
      await rename(extracted, dest)
    } finally {
      await rm(scratch, { recursive: true, force: true })
    }
  }
  const dir = await toolDirectory(dest)
  if (!dir || !(await canConvert(ffNames.map(name => join(dir, name))))) throw new Error('The local FFmpeg setup could not start.')
  process.env.STUDIO_FFMPEG_DIR = dir
}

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
  const npm = resolve(dirname(process.execPath), win ?
    'node_modules/npm/bin/npm-cli.js' : '../lib/node_modules/npm/bin/npm-cli.js')
  if (!(await exists(npm))) throw new Error('The selected Node.js install is missing npm.')
  console.log('Installing the locked Studio dependencies with package scripts disabled.')
  await foreground(process.execPath, [npm, 'ci', '--ignore-scripts', '--no-audit', '--no-fund',
    '--registry=https://registry.npmjs.org', '--cache=' + join(runtime, 'npm-cache')])
  await writeFile(marker, checksum)
}

try {
  await mkdir(runtime, { recursive: true })
  await ffmpegSetup()
  await setupPackages()
  if (process.argv.includes('--test')) await foreground(process.execPath, ['--test'])
  else if (!process.argv.includes('--setup-only')) await foreground(process.execPath, ['server.mjs', '--open'])
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
