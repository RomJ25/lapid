import { useState, useEffect, useRef } from 'react'
import { poll, procedureReader, READ_EVERY, type Connection, type ProcedureState } from './client'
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
// Read as soon as an alert is chosen, so the text is ready when it is asked for,
// and again every half minute while it is open.
export function useProcedure(open: boolean, soon: boolean) {
  const [state, set] = useState<ProcedureState>({ failed: false, busy: false })
  const ref = useRef<ReturnType<typeof procedureReader> | null>(null)
  useEffect(() => {
    const task = procedureReader(set)
    ref.current = task
    return () => task.stop()
  }, [])
  useEffect(() => {
    if (soon && !ref.current?.has()) void ref.current?.read()
  }, [soon])
  useEffect(() => {
    if (!open) return
    const read = () => {
      if (!document.hidden) void ref.current?.read()
    }
    read()
    const interval = setInterval(read, READ_EVERY)
    window.addEventListener('online', read)
    document.addEventListener('visibilitychange', read)
    return () => {
      clearInterval(interval)
      window.removeEventListener('online', read)
      document.removeEventListener('visibilitychange', read)
    }
  }, [open])
  return { ...state, refresh: () => void ref.current?.read() }
}
