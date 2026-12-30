import { useEffect, useRef, useState } from 'react'
import { ApiError, type createApi } from '../services/api'
import type { Focus } from '../services/focus'
import { localDay } from '../services/moods'

export type FocusSave = { state?: 'saving' | 'saved' | 'failed'; retry: () => void }

/** Saves a session once when its timer reaches the end, on any tab. */
export function useFocusSave(api: ReturnType<typeof createApi>, { deadline, duration }: Focus): FocusSave {
  const [state, setState] = useState<FocusSave['state']>()
  const sent = useRef<number | null>(null)
  async function save(end: number) {
    setState('saving')
    try {
      await api.saveFocus(localDay(new Date(end)), Math.round(duration / 60000))
      setState('saved')
    } catch (e) {
      // 404 only means a server older than contract 0.6. The timer still works there.
      setState(e instanceof ApiError && e.status === 404 ? undefined : 'failed')
    }
  }
  useEffect(() => {
    if (deadline === null || sent.current === deadline) return
    setState(undefined)
    const timer = setTimeout(() => { sent.current = deadline; void save(deadline) }, Math.max(0, deadline - Date.now()))
    return () => clearTimeout(timer)
  }, [api, deadline, duration])
  return { state, retry: () => { if (deadline !== null && state === 'failed') void save(deadline) } }
}
