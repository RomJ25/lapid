// Public interface of the packed Worker, with an isolated in-memory DB.
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { openStore } from '../server/sqlite.mjs'
import { parseSnapshot, parseProcedure } from '../src/system/contract.ts'
import { catalog } from '../src/config/catalog.ts'
import service from '../dist/server/index.js'
const DB = openStore()
const get = (path) => service.fetch(new Request('https://local.test/' + path), { DB })
try {
  const page = await get('')
  const html = await page.text()
  assert.equal(page.status, 200)
  assert(html.includes('lang="he"') && html.includes('dir="rtl"'))
  const urls = [
    'app.css',
    'app.js',
    'assets/mark.svg',
    'assets/coast.jpg',
    'assets/relief.png',
    'assets/regions.png',
    'assets/surface.png',
    'assets/inter.woff2',
    'assets/NotoSansHebrew-Regular.ttf',
    'assets/NotoSansHebrew-Bold.ttf',
    'assets/NotoSerifHebrew-Bold.ttf',
    'licenses.txt',
  ]
  for (const path of urls) {
    const res = await get(path)
    assert.equal(res.status, 200)
    assert(Buffer.from(await res.arrayBuffer()).equals(readFileSync('.cache/client/' + path)))
  }
  const first = parseSnapshot(await (await get('api/v1/snapshot')).json())
  assert.equal(first.rows.length, catalog.length)
  const guide = parseProcedure(await (await get('api/v1/procedure')).json())
  assert(guide.sample && guide.general)
  const second = parseSnapshot(await (await get('api/v1/snapshot?since=' + first.asOf)).json())
  assert(second.rows.length >= catalog.length)
  for (const privateFile of [
    '.openai/hosting.json',
    'service.sqlite',
    'server/index.js',
    'Halapid-source.zip',
  ])
    assert.equal((await get(privateFile)).status, 404)
  console.log('Worker API, SQLite, all embedded files and visibility checks passed')
} finally {
  DB.close()
}
