import { cp, mkdir, readFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'

const stage = resolve(process.argv[2])
const wasm = resolve(process.argv[3])
const lock = JSON.parse(await readFile('package-lock.json', 'utf8'))
const files = ['server.mjs', 'media.mjs', 'webp.mjs', 'whatsapp.mjs', 'package.json', 'public']
await mkdir(stage, { recursive: true })
await Promise.all(files.map(file => cp(file, join(stage, file), { recursive: true })))
await cp(wasm, join(stage, 'studio-media.wasm'))
for (const [path, pkg] of Object.entries(lock.packages)) {
  if (!path || pkg.dev || pkg.optional) continue
  const target = join(stage, path)
  await mkdir(dirname(target), { recursive: true })
  await cp(path, target, {
    recursive: true,
    filter: source => source === path || !source.slice(path.length + 1).split(/[\\/]/).includes('node_modules')
  })
}
