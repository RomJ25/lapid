import { lstatSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { zipSync, unzipSync } from 'fflate'
import assert from 'node:assert/strict'
const files = {}
function add(path) {
  const stat = lstatSync(path)
  if (stat.isSymbolicLink()) throw Error('Symlink: ' + path)
  if (stat.isDirectory()) {
    for (const name of readdirSync(path).sort()) if (!name.startsWith('.')) add(path + '/' + name)
  } else files['Halapid/' + path] = new Uint8Array(readFileSync(path))
}
for (const dir of [
  'index.html',
  '.gitignore',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'vite.config.ts',
  'README.md',
  'src',
  'public',
  'scripts',
  'server',
  'drizzle',
  'tests',
])
  add(dir)
const blob = zipSync(files, { level: 7, mtime: new Date(2025, 0, 1) })
const back = unzipSync(blob)
for (const [name, bytes] of Object.entries(files)) assert(Buffer.from(bytes).equals(back[name]))
mkdirSync('artifacts', { recursive: true })
writeFileSync('artifacts/Halapid-source.zip', blob)
console.log('Verified ' + Object.keys(files).length + ' source files')
