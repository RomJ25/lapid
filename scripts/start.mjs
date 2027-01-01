import { createServer } from 'node:http'
import { localStore } from '../server/sqlite.mjs'
import service from '../dist/server/index.js'
const store = localStore()
const port = Number(process.env.PORT || 4173)
const { PROCEDURE_URL } = process.env
if (PROCEDURE_URL && !/^https?:\/\/[^/]/.test(PROCEDURE_URL)) {
  console.error('PROCEDURE_URL must start with http:// or https://')
  process.exit(1)
}
const server = createServer(async (req, res) => {
  try {
    const request = new Request('http://localhost' + req.url, {
      method: req.method,
      headers: { 'sec-fetch-site': req.headers['sec-fetch-site'] || 'none' },
    })
    const response = await service.fetch(request, { DB: store, PROCEDURE_URL })
    res.writeHead(response.status, Object.fromEntries(response.headers))
    res.end(Buffer.from(await response.arrayBuffer()))
  } catch {
    res.writeHead(500)
    res.end()
  }
})
server.on('close', () => store.close())
server.listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port))
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close())
