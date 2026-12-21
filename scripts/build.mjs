import { build } from 'vite'
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync } from 'node:fs'
import { health, fileMap } from './assets.mjs'
import { readAtlas } from '../src/atlas/boundaries.ts'
import assert from 'node:assert/strict'
const raw = JSON.parse(readFileSync('src/config/civil.geojson', 'utf8'))
const layer = readAtlas(raw, 'civil.geojson')
assert.equal(layer.skipped, 0, 'Invalid or invisible admin geometry')
await build()
const client = '.cache/client',
  files = fileMap(client)
const metrics = health(client, client)
assert(metrics.clientKiB > 0 && metrics.missingFilesPct === 0 && files['/index.html'])
await build({
  configFile: false,
  publicDir: false,
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    ssr: 'server/worker.ts',
    minify: 'esbuild',
    rollupOptions: {
      output: { entryFileNames: 'server/index.js', format: 'es', inlineDynamicImports: true },
    },
  },
})
const filename = 'dist/server/index.js'
const code = readFileSync(filename, 'utf8')
writeFileSync(
  filename,
  'const FILES=' + JSON.stringify(files) + ', HEALTH=' + JSON.stringify(metrics) + ';\n' + code,
)
mkdirSync('dist/.openai', { recursive: true })
const manifest = '.openai/hosting.json'
if (existsSync(manifest)) cpSync(manifest, 'dist/' + manifest)
else writeFileSync('dist/' + manifest, JSON.stringify({ d1: 'DB' }))
cpSync('drizzle', 'dist/drizzle', { recursive: true })
console.log(
  'Worker ready · ' + Object.keys(files).length + ' assets · ' + layer.places.length + ' regions',
)
