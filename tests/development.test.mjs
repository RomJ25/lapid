import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { resolveConfig } from 'vite'
import { parseSnapshot, parseProtocol } from '../src/system/contract.ts'

// Resolve the real Vite configuration and call its middleware directly.
// Isolate the test DB even when the developer already has months of local data.
test('Vite development API starts from an empty SQLite store and serves both endpoints', async (t) => {
  const config = await resolveConfig({}, 'serve')
  const middleware = config.plugins.find((p) => p.name === 'service-api')
  assert(middleware)
  let serve, close
  const project = process.cwd()
  const scratch = mkdtempSync(join(process.cwd(), 'lapid-dev-'))
  t.after(() => {
    close?.()
    rmSync(scratch, { recursive: true, force: true })
  })
  try {
    process.chdir(scratch)
    middleware.configureServer({
      httpServer: {
        once: (_, listener) => {
          close = listener
        },
      },
      middlewares: {
        use: (handler) => {
          serve = handler
        },
      },
    })
  } finally {
    process.chdir(project)
  }
  assert(existsSync(join(scratch, '.cache/service.sqlite')))
  async function fetchLocal(path) {
    let result, status
    await serve(
      { url: '/api/v1/' + path, method: 'GET', headers: {} },
      {
        writeHead(code) {
          status = code
        },
        end(text) {
          result = text
        },
      },
      (err) => {
        throw err ?? Error('missing middleware')
      },
    )
    assert.equal(status, 200)
    return JSON.parse(result)
  }
  const first = parseSnapshot(await fetchLocal('snapshot'))
  assert.equal(first.version, 1)
  assert(parseProtocol(await fetchLocal('communications')).steps.length)
  const delta = parseSnapshot(await fetchLocal('snapshot?since=' + first.asOf))
  assert(delta.asOf >= first.asOf)
  let passed = false
  await serve({ url: '/app.js' }, null, () => {
    passed = true
  })
  assert(passed)
})
