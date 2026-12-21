import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs'
import { resolveName } from '../src/atlas/boundaries.ts'
const required = [
  'coast.jpg',
  'inter.woff2',
  'mark.svg',
  'regions.png',
  'relief.png',
  'surface.jpg',
  'NotoSansHebrew-Bold.ttf',
  'NotoSansHebrew-Regular.ttf',
  'NotoSerifHebrew-Bold.ttf',
]
const bytes = (file) => (existsSync(file) ? statSync(file).size : 0)
export function health(dir, client) {
  const missing = required.filter((n) => !bytes(dir + '/assets/' + n)).length
  const geo = JSON.parse(readFileSync('src/config/civil.geojson', 'utf8'))
  const features = geo.features || [geo]
  const empty = features.filter(
    (f, index) => resolveName(f.properties, index + 1).origin !== 'hebrew',
  ).length
  const clientSize = client ? bytes(client + '/app.js') + bytes(client + '/app.css') : 0
  return {
    missingFilesPct: (100 * missing) / required.length,
    missingHebrewPct: features.length ? (100 * empty) / features.length : 100,
    clientKiB: client ? clientSize / 1024 : null,
  }
}
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
}
export function fileMap(dir) {
  const fileEntries = {}
  function walk(folder) {
    for (const name of readdirSync(dir + folder, { withFileTypes: true })) {
      const file = folder + '/' + name.name
      if (name.isDirectory()) {
        walk(file)
        continue
      }
      const mime = types[file.slice(file.lastIndexOf('.'))]
      if (!name.isFile() || !mime) throw Error('Unsupported file ' + file)
      fileEntries[file] = [mime, readFileSync(dir + file).toString('base64')]
    }
  }
  walk('')
  return fileEntries
}
