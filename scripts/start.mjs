import { createServer } from 'node:http'
import { localStore } from '../server/sqlite.mjs'
import service from '../dist/server/index.js'
const store = localStore()
const port = Number(process.env.PORT || 4173)
const server = createServer(async (req, res) => {
  try {
    const request = new Request('http://localhost' + req.url, {
      method: req.method,
      headers: { 'sec-fetch-site': req.headers['sec-fetch-site'] || 'none' },
    })
    const response = await service.fetch(request, { DB: store })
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
