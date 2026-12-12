import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { gunzipSync } from 'node:zlib'

const run = promisify(execFile)
const base = 'https://packages.termux.dev/apt/termux-main/'
const mirror = 'https://packages-cf.termux.dev/apt/termux-main/'
const abiMap = { x86_64: 'x86_64', 'arm64-v8a': 'aarch64' }
const fingerprint = 'CC72CF8BA7DBFA0182877D045A897D96E57CF20C'
const gpg = process.env.STUDIO_GPG || 'gpg'
const tar = process.platform === 'win32' ? 'tar.exe' : 'tar'
const stage = resolve(process.argv[2] ?? '.runtime/apk')
const abis = process.argv.slice(3)
if (!abis.length || abis.some(abi => !abiMap[abi])) throw Error('Specify x86_64 or arm64-v8a.')
const hash = (bytes, algorithm = 'sha256') => createHash(algorithm).update(bytes).digest('hex')

function neededLibraries(elf) {
  if (elf.subarray(0, 6).toString('hex') !== '7f454c460201') throw Error('Expected a 64-bit Android ELF file.')
  const value = offset => Number(elf.readBigUInt64LE(offset))
  const first = value(32)
  const stride = elf.readUInt16LE(54)
  const headers = Array.from({ length: elf.readUInt16LE(56) }, (_, index) => first + index * stride)
  const dynamic = headers.find(offset => elf.readUInt32LE(offset) === 2)
  if (dynamic === undefined) return []
  const dependencies = []
  let stringAddress
  const start = value(dynamic + 8)
  const end = start + value(dynamic + 32)
  for (let offset = start; offset < end; offset += 16) {
    const tag = value(offset)
    if (tag === 0) break
    if (tag === 1) dependencies.push(value(offset + 8))
    if (tag === 5) stringAddress = value(offset + 8)
  }
  if (!dependencies.length) return []
  const segment = headers.find(offset => elf.readUInt32LE(offset) === 1 &&
    stringAddress >= value(offset + 16) && stringAddress < value(offset + 16) + value(offset + 32))
  if (segment === undefined) throw Error('Invalid Android ELF string table.')
  const strings = value(segment + 8) + stringAddress - value(segment + 16)
  return dependencies.map(index => elf.toString('ascii', strings + index, elf.indexOf(0, strings + index)))
}

async function download(url, destination, expected) {
  if (expected) {
    const cached = await readFile(destination).catch(() => null)
    if (cached && hash(cached) === expected) return cached
  }
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(120_000) })
      if (!response.ok) throw Error(`${response.status} ${url}`)
      const data = Buffer.from(await response.arrayBuffer())
      if (expected && hash(data) !== expected) throw Error(`Checksum mismatch: ${url}`)
      await writeFile(destination, data)
      return data
    } catch (error) {
      if (attempt === 3) throw error
    }
  }
}

await mkdir(join(stage, 'keyring'), { recursive: true })
const inRelease = await download(base + 'dists/stable/InRelease', join(stage, 'InRelease'))
const keyBase = 'https://raw.githubusercontent.com/termux/termux-packages/master/packages/termux-keyring/'
await download(keyBase + 'termux-autobuilds.gpg', join(stage, 'keyring', 'termux-autobuilds.gpg'))
const { stdout: signature } = await run(gpg, ['--homedir', 'keyring', '--batch', '--no-autostart',
  '--no-default-keyring', '--keyring', 'termux-autobuilds.gpg', '--trust-model', 'always',
  '--status-fd', '1', '--verify', 'InRelease'], { cwd: stage })
if (!signature.includes('[GNUPG:] VALIDSIG ' + fingerprint + ' ')) throw Error('Unexpected Termux repository signer.')

const downloads = join(stage, 'packages')
await mkdir(downloads, { recursive: true })

async function prepare(abi) {
  const index = `main/binary-${abiMap[abi]}/Packages.gz`
  const entry = inRelease.toString().split(/\r?\n/).map(line => line.trim().split(/\s+/))
    .find(fields => fields[0]?.length === 64 && fields[2] === index)
  if (!entry) throw Error(`No signed Termux index for ${abi}.`)
  const compressed = await download(base + 'dists/stable/' + index, join(stage, abiMap[abi] + '-Packages.gz'), entry[0])
  const data = gunzipSync(compressed)
  const catalog = new Map()
  for (const paragraph of data.toString().split(/\r?\n\r?\n/)) {
    const fields = Object.fromEntries([...paragraph.matchAll(/^([A-Za-z0-9-]+): (.*)$/gm)].map(match => match.slice(1)))
    if (fields.Package) catalog.set(fields.Package, fields)
  }
  const selected = new Map()
  function add(name) {
    // Python is a packaging helper for libplacebo. Studio uses CPU filters only.
    if (selected.has(name) || ['python', 'vulkan-icd'].includes(name)) return
    const pkg = catalog.get(name)
    if (!pkg) throw Error(`Missing Termux package: ${name}`)
    selected.set(name, pkg)
    for (const dependency of (pkg.Depends ?? '').split(',').filter(Boolean)) {
      const options = dependency.split('|').map(option => option.trim().split(/\s+/)[0])
      add(options.find(option => catalog.has(option)) ?? options[0])
    }
  }
  // The Termux FFmpeg build links libavformat against curl, even though the
  // current FFmpeg package metadata does not declare that dependency.
  // Use the generic loader so CPU filters do not load the device Vulkan stack.
  for (const name of ['nodejs-lts', 'ffmpeg', 'libcurl', 'vulkan-loader-generic', 'ca-certificates']) add(name)
  const bytes = [...selected.values()].reduce((total, pkg) => total + Number(pkg.Size), 0)
  console.log(`${abi}: ${selected.size} Termux packages (${(bytes / 1e6).toFixed(1)} MB downloaded).`)
  const runtime = join(stage, abi)
  const lib = join(runtime, 'lib')
  await mkdir(lib, { recursive: true })
  const aliases = new Map()
  const notices = []
  const queue = [...selected.values()]
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let pkg; (pkg = queue.shift());) {
      const filename = basename(pkg.Filename)
      const deb = join(downloads, filename.replaceAll(':', '_'))
      const bytes = await download(mirror + pkg.Filename, deb, pkg.SHA256)
        .catch(() => download(base + pkg.Filename, deb, pkg.SHA256))
      const dir = join(runtime, pkg.Package)
      await mkdir(dir, { recursive: true })
      let data
      for (let offset = 8; offset < bytes.length;) {
        const member = bytes.toString('ascii', offset, offset + 16).trim().replace(/\/$/, '')
        const size = Number(bytes.toString('ascii', offset + 48, offset + 58).trim())
        if (!Number.isSafeInteger(size) || size < 0 || offset + 60 + size > bytes.length) throw Error('Invalid deb: ' + filename)
        if (member.startsWith('data.tar')) {
          data = join(dir, member)
          await writeFile(data, bytes.subarray(offset + 60, offset + 60 + size))
          break
        }
        offset += 60 + size + (size % 2)
      }
      if (!data) throw Error('Missing data archive: ' + filename)
      const { stdout } = await run(tar, ['-tvf', data], { cwd: dir, maxBuffer: 32_000_000 })
      const files = []
      const links = []
      for (const line of stdout.split(/\r?\n/)) {
        const name = line.match(/(?:^|\s)(\.?\/?data\/data\/com\.termux\/files\/usr\/[^\s]+)(?:\s|$)/)?.[1]
        if (!name) continue
        const file = basename(name)
        if (/\/lib\/[^/]+\.so(?:\.[\w.-]+)?$/.test(name)) {
          if (line.startsWith('-')) files.push(name)
          if (line.startsWith('l')) links.push([file, basename(line.split(' -> ').at(-1).trim())])
        }
        if (line.startsWith('-') && /\/(?:bin\/(?:node|ffmpeg|ffprobe)|etc\/tls\/cert\.pem|share\/doc\/[^/]+\/copyright)$/.test(name)) files.push(name)
      }
      if (files.length) await run(tar, ['-xf', data, ...files], { cwd: dir })
      for (const [name, target] of links) aliases.set(name, target)
      for (const file of files) {
        const name = basename(file)
        const extracted = join(dir, file)
        if (name === 'copyright') notices.push(`# ${pkg.Package} ${pkg.Version}\n\n${await readFile(extracted, 'utf8')}`)
        else if (name === 'cert.pem') await copyFile(extracted, join(stage, 'ca-bundle.crt'))
        else if (['node', 'ffmpeg', 'ffprobe'].includes(name)) await copyFile(extracted, join(lib, `libstudio_${name}.so`))
        else {
          const packaged = `libstudio_${hash(name).slice(0, 16)}.so`
          await copyFile(extracted, join(lib, packaged))
          aliases.set(name, packaged)
        }
      }
    }
  }))
  const rows = []
  for (const [name, target] of aliases) {
    let packaged = target
    const visited = new Set([name])
    while (aliases.has(packaged) && !visited.has(packaged)) {
      visited.add(packaged)
      packaged = aliases.get(packaged)
    }
    if (/^libstudio_[a-f0-9]+\.so$/.test(packaged)) rows.push(`${name} ${packaged}`)
  }
  const system = new Set(['libc.so', 'libdl.so', 'liblog.so', 'libm.so'])
  const names = new Map(rows.map(row => row.split(' ')))
  const linked = new Set()
  async function include(name) {
    if (linked.has(name)) return
    linked.add(name)
    for (const dependency of neededLibraries(await readFile(join(lib, name)))) {
      if (system.has(dependency)) continue
      const target = names.get(dependency)
      if (!target) throw Error(`${abi}: ${name} is missing ${dependency}.`)
      await include(target)
    }
  }
  for (const binary of ['node', 'ffmpeg', 'ffprobe']) await include(`libstudio_${binary}.so`)
  const files = (await readdir(lib)).filter(name => linked.has(name))
  await writeFile(join(runtime, 'runtime-files.txt'), files.sort().join('\n') + '\n')
  await writeFile(join(runtime, 'runtime-links.txt'), rows.filter(row => linked.has(row.split(' ')[1])).sort().join('\n') + '\n')
  await writeFile(join(runtime, 'packages.json'), JSON.stringify([...selected.values()].map(pkg => ({
    package: pkg.Package, version: pkg.Version, file: pkg.Filename, sha256: pkg.SHA256
  })), null, 2) + '\n')
  await writeFile(join(runtime, 'notices.txt'), notices.sort().join('\n\n'))
}

await Promise.all([...new Set(abis)].map(prepare))
