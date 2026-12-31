import { useEffect, useState } from 'react'
import type { Timeline } from './archive'
import { readSnapshot, type Snapshot } from './timeline.ts'

export const TIMELINE_URL = process.env.NEXT_PUBLIC_HHA_TIMELINE_URL || process.env.NEXT_PUBLIC_TIMELINE_URL || 'https://fanart.xiaoyuan151.top/timeline.json'
const interval = 60_000

export async function fetchSnapshot(signal: AbortSignal, previous?: Snapshot) {
  const response = await fetch(TIMELINE_URL, {
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
  })
  if (!response.ok) throw new Error(`Timeline request failed (${response.status})`)
  return readSnapshot(await response.text(), previous)
}

export function useArchive() {
  const [data, setData] = useState<Timeline>()
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    let snapshot: Snapshot | undefined
    let timer: number | undefined
    let loading = false
    let lastSuccess = 0

    async function load() {
      if (loading || document.hidden) return
      loading = true
      try {
        const next = await fetchSnapshot(controller.signal, snapshot)
        if (controller.signal.aborted) return
        lastSuccess = Date.now()
        if (next !== snapshot) {
          snapshot = next
          setData(next.data)
          setError(false)
        }
      } catch {
        if (!controller.signal.aborted && !snapshot) setError(true)
      } finally {
        loading = false
        if (!controller.signal.aborted && !document.hidden) timer = window.setTimeout(load, interval)
      }
    }

    function resume() {
      window.clearTimeout(timer)
      if (document.hidden || loading) return
      const remaining = lastSuccess + interval - Date.now()
      if (remaining > 0) timer = window.setTimeout(load, remaining)
      else void load()
    }

    void load()
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('focus', resume)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('focus', resume)
    }
  }, [attempt])
  return { data, error, retry() { setError(false); setAttempt(n => n+1) } }
}
