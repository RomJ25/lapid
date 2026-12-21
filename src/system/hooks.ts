import { useState, useEffect, useRef } from 'react'
import { poll, getProtocol, type Connection } from './client'
import type { Protocol } from './contract'
export function useService() {
  const [status, set] = useState<Connection>({ failed: false, updating: true })
  const ref = useRef<ReturnType<typeof poll> | null>(null)
  useEffect(() => {
    const task = poll(set)
    ref.current = task
    const resume = () => {
      if (!document.hidden) task.resume()
    }
    window.addEventListener('online', task.resume)
    document.addEventListener('visibilitychange', resume)
    return () => {
      task.stop()
      window.removeEventListener('online', task.resume)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [])
  return { ...status, retry: () => void ref.current?.refresh() }
}
export function useProtocol() {
  const [data, set] = useState<Protocol>()
  const [failed, fail] = useState(false)
  const [revision, reload] = useState(0)
  useEffect(() => {
    let live = true
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 10000)
    fail(false)
    getProtocol(controller.signal)
      .then((p) => {
        if (live) set(p)
      })
      .catch(() => {
        if (live) fail(true)
      })
      .finally(() => clearTimeout(timeout))
    return () => {
      live = false
      clearTimeout(timeout)
      controller.abort()
    }
  }, [revision])
  return { data, failed, retry: () => reload((n) => n + 1) }
}
