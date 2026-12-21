import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
// Local SQLite follows the same ordered migrations and parameterized statements as D1.
export function openStore(path = ':memory:') {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA busy_timeout = 5000;')
  const migrations = fileURLToPath(new URL('../drizzle/', import.meta.url))
  const files = readdirSync(migrations)
    .filter((f) => f.endsWith('.sql'))
    .sort()
  const version = db.prepare('PRAGMA user_version').get().user_version
  if (version > files.length) throw Error('Database is newer than the checkout')
  for (const [i, file] of files.entries()) {
    if (i < version) continue
    db.exec('BEGIN IMMEDIATE')
    try {
      db.exec(readFileSync(migrations + '/' + file, 'utf8'))
      db.exec('PRAGMA user_version = ' + (i + 1))
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      db.close()
      throw e
    }
  }
  return {
    prepare(sql) {
      const stmt = db.prepare(sql)
      const bound = (args) => ({
        bind: (...values) => bound(values),
        all: async () => ({ results: stmt.all(...args) }),
        execute: () => stmt.run(...args),
      })
      return bound([])
    },
    async batch(stmts) {
      db.exec('BEGIN IMMEDIATE')
      try {
        for (const s of stmts) s.execute()
        db.exec('COMMIT')
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    },
    close: () => db.close(),
  }
}
export function localStore() {
  mkdirSync('.cache', { recursive: true })
  return openStore('.cache/service.sqlite')
}
