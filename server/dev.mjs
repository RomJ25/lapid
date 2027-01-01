import { api } from './api.ts'
import { procedureSource } from './procedure.ts'
import { localStore } from './sqlite.mjs'
import { health } from '../scripts/assets.mjs'
import { existsSync } from 'node:fs'
export function developmentApi() {
  return {
    name: 'service-api',
    configureServer(server) {
      const store = localStore()
      const procedure = procedureSource(process.env.PROCEDURE_URL)
      server.httpServer?.once('close', () => store.close())
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next()
        try {
          const url = 'http://localhost' + req.url
          const request = new Request(url, {
            method: req.method,
            headers: { 'sec-fetch-site': req.headers['sec-fetch-site'] || 'none' },
          })
          const response = await api(
            request,
            store,
            health('public', existsSync('.cache/client/app.js') ? '.cache/client' : undefined),
            undefined,
            procedure,
          )
          res.writeHead(response.status, Object.fromEntries(response.headers))
          res.end(await response.text())
        } catch (e) {
          next(e)
        }
      })
    },
  }
}
