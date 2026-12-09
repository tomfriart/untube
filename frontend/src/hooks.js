import { useCallback, useEffect, useRef, useState } from 'react'
import { apiFetch } from './utils'

export function useApi(url, opts = {}) {
  const { interval = 0, enabled = true, initial = null, ...fetchOpts } = opts
  const [data, setData] = useState(initial)
  const [loading, setLoading] = useState(!!url)
  const [error, setError] = useState(null)
  const abortRef = useRef(null)

  const refresh = useCallback(async () => {
    if (!url || !enabled) return null
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setLoading(true)
    setError(null)
    try {
      const r = await apiFetch(url, { ...fetchOpts, signal: controller.signal })
      if (!r.ok) throw new Error(`Request failed (${r.status})`)
      const json = await r.json()
      setData(json)
      return json
    } catch (e) {
      if (e.name !== 'AbortError') setError(e)
      return null
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [url, enabled, JSON.stringify(fetchOpts)])

  useEffect(() => {
    if (!enabled) return
    refresh()
    if (!interval) return
    const id = setInterval(refresh, interval)
    return () => {
      clearInterval(id)
      abortRef.current?.abort()
    }
  }, [refresh, interval, enabled])

  return { data, setData, loading, error, refresh }
}

export function usePolling(fn, interval, deps = [], enabled = true) {
  const fnRef = useRef(fn)
  useEffect(() => { fnRef.current = fn }, [fn])
  useEffect(() => {
    if (!enabled || !interval) return
    fnRef.current?.()
    const id = setInterval(() => fnRef.current?.(), interval)
    return () => clearInterval(id)
  }, [interval, enabled, ...deps])
}

export function usePersistedSetting(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw === null ? initial : JSON.parse(raw)
    } catch {
      return initial
    }
  })
  const update = useCallback(next => {
    setValue(prev => {
      const resolved = typeof next === 'function' ? next(prev) : next
      try { localStorage.setItem(key, JSON.stringify(resolved)) } catch {}
      return resolved
    })
  }, [key])
  return [value, update]
}
