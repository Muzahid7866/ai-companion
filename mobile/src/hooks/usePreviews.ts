import { useEffect, useState } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'

// One non-sensitive, device-wide preference. Never persist message or note text.
const key = 'companion.showPreviews.v1'
export function usePreviews() {
  const [enabled, setEnabled] = useState(false)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    AsyncStorage.getItem(key).then(value => {
      if (active) setEnabled(value === null || value === 'on')
    }).catch(() => {
      if (active) setError('Couldn’t read this setting. Previews are hidden.')
    }).finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [])
  async function change(next: boolean) {
    if (busy) return
    setBusy(true)
    setError('')
    if (!next) setEnabled(false)
    try {
      await AsyncStorage.setItem(key, next ? 'on' : 'off')
      setEnabled(next)
    } catch {
      setError('Couldn’t save this setting. Previews are hidden for this session.')
      setEnabled(false)
    } finally { setBusy(false) }
  }
  return { enabled, busy, error, change }
}
export type PreviewSetting = ReturnType<typeof usePreviews>
