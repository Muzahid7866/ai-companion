import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import * as LocalAuth from 'expo-local-authentication'
import { shouldLock } from '../services/lock'

const key = 'companion.appLock.v1'
const noScreenLock = 'Set a screen lock (PIN, pattern or fingerprint) in your phone settings first.'

/** One device-wide setting. The phone checks the fingerprint or PIN; the app never sees either. */
export function useAppLock(signedIn: boolean) {
  const [ready, setReady] = useState(false)
  const [enabled, setEnabled] = useState(false)
  const [locked, setLocked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const asking = useRef(false)
  const leftAt = useRef<number | null>(null)

  useEffect(() => {
    // An unreadable setting counts as on, so a storage fault never opens the app.
    SecureStore.getItemAsync(key).then(value => value === 'on', () => true)
      .then(on => { setEnabled(on); setLocked(on); setReady(true) })
  }, [])

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      // The phone's own PIN screen also sends the app to the background.
      if (asking.current) return
      if (state === 'background') leftAt.current = Date.now()
      else if (state === 'active') {
        if (shouldLock(enabled, leftAt.current, Date.now())) setLocked(true)
        leftAt.current = null
      }
    })
    return () => sub.remove()
  }, [enabled])

  // Signing in just proved who this is.
  useEffect(() => { if (ready && !signedIn) { setLocked(false); setError('') } }, [ready, signedIn])

  const ask = useCallback(async (promptMessage: string) => {
    if (asking.current) return false
    asking.current = true
    setBusy(true)
    setError('')
    try {
      if (await LocalAuth.getEnrolledLevelAsync() === LocalAuth.SecurityLevel.NONE) {
        setError(noScreenLock)
        return false
      }
      const result = await LocalAuth.authenticateAsync({ promptMessage })
      if (!result.success && !['user_cancel', 'system_cancel', 'app_cancel'].includes(result.error)) {
        setError(result.error === 'lockout' ? 'Too many tries. Wait a moment and try again.' : 'Couldn’t confirm it’s you. Try again.')
      }
      return result.success
    } catch {
      setError('Couldn’t confirm it’s you. Try again.')
      return false
    } finally {
      asking.current = false
      leftAt.current = null
      setBusy(false)
    }
  }, [])

  const unlock = useCallback(async () => { if (await ask('Unlock Companion')) setLocked(false) }, [ask])

  async function change(next: boolean) {
    if (busy || !await ask(next ? 'Turn on app lock' : 'Turn off app lock')) return
    try {
      await SecureStore.setItemAsync(key, next ? 'on' : 'off')
      setEnabled(next)
    } catch { setError('Couldn’t save this setting. Try again.') }
  }

  return { ready, enabled, locked: locked && signedIn, busy, error, unlock, change }
}
export type AppLock = ReturnType<typeof useAppLock>
