import { useEffect, useMemo, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { fetch as expoFetch } from 'expo/fetch'
import * as SecureStore from 'expo-secure-store'
import type { Session } from '../types/contract'
import { ApiError, createApi } from '../services/api'
import { consent } from './useConsent'
import { cancelReminder } from './useReminder'
import { createSession, StorageError, type Mode } from '../services/session'

const key = 'companion.session.v1'
const origin = process.env.EXPO_PUBLIC_API_BASE_URL?.trim().replace(/\/+$/, '') ?? ''
const local = /^http:\/\/(?:localhost|127\.0\.0\.1|10\.0\.2\.2)(?::\d+)?$/i.test(origin)
const configured = local || /^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(origin)
const sendOnce: typeof fetch = async (url, options) => {
  // React Native's own fetch can't send this form or hand over an answer while it is still arriving.
  if (typeof url === 'string' && (options?.body instanceof FormData || url.endsWith('/chat/stream'))) {
    return expoFetch(url, {
      method: options?.method, headers: options?.headers as Record<string, string>,
      body: options?.body ?? undefined, signal: options?.signal ?? undefined,
    }) as unknown as Promise<Response>
  }
  return fetch(url, options)
}

const service = createSession(origin, {
  read: () => SecureStore.getItemAsync(key),
  save: value => SecureStore.setItemAsync(key, value),
  clear: () => SecureStore.deleteItemAsync(key),
}, sendOnce)

function message(error: unknown) {
  if (error instanceof StorageError) return 'Couldn’t save your session securely. Please sign in again.'
  if (error instanceof ApiError) {
    switch (error.status) {
      case 401: return 'The email or password didn’t match.'
      case 403: return error.code === 'WRONG_PASSWORD'
        ? 'Incorrect password. Your account is unchanged. Check your password and try again.'
        : 'This action isn’t available for your account.'
      case 408: return 'Request timed out. Check your connection and account before trying again.'
      case 502: return 'Unexpected server response. Check your account before trying again.'
      case 500: return 'Server error. Check your account before trying again.'
      case 409: return 'This email is already registered. Try signing in.'
      case 429: return 'Too many attempts. Please wait before trying again.'
      case 400: return 'Check your details and try again.'
    }
  }
  return 'Couldn’t confirm the request. Check your connection and try again.'
}

export function useSession() {
  const [session, setSession] = useState<(Session & { email?: string }) | null>(null)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [blocked, setBlocked] = useState(false)
  const lock = useRef(false)
  const active = useRef(session)
  active.current = session

  async function run(task: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try { await task() }
    catch (e) { setError(message(e)) }
    finally { lock.current = false; setReady(true); setBusy(false) }
  }

  useEffect(() => {
    if (!configured) { setBusy(false); return }
    void run(async () => {
      try { setSession(await service.restore()) }
      catch { setBlocked(true) }
    })
  }, [])

  async function clearLocal() {
    setSession(null)
    try { await service.clear(); setBlocked(false) }
    catch { setBlocked(true) }
  }

  useEffect(() => {
    if (!session || busy) return
    const remaining = () => Date.parse(session.expiresAt) - Date.now()
    const check = () => {
      if (remaining() <= 0) void run(async () => {
        await clearLocal()
        setError('Your session expired. Please sign in again.')
      })
    }
    const timer = setTimeout(check, Math.max(0, remaining()))
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') check()
    })
    return () => { clearTimeout(timer); listener.remove() }
  }, [session, busy])

  const api = useMemo(() => {
    if (!session) return null
    return createApi(origin, () => session.token, async (url, options) => {
      const result = Date.parse(session.expiresAt) <= Date.now()
        ? null : await sendOnce(url, options)
      if (!result || result.status === 401) {
        if (active.current === session) {
          await run(async () => {
            await clearLocal()
            setError('Your session expired. Please sign in again.')
          })
        }
        throw new ApiError(401, 'UNAUTHORIZED', 'Expired')
      }
      return result
    })
  }, [session])

  function end(password?: string) {
    if (!session) return
    return run(async () => {
      try {
        await service.end(session, password)
        if (password !== undefined && session.email) await consent.forget(session.email)
        await cancelReminder().catch(() => {})
        setSession(null)
      } catch (e) {
        if (e instanceof StorageError) {
          setSession(null)
          setBlocked(true)
        } else if (e instanceof ApiError && e.status === 401) {
          setSession(null)
          setError(password === undefined ? 'Please sign in again.' :
            'Deletion wasn’t confirmed. Sign in again and check your password.')
        } else throw e
      }
    })
  }

  return {
    api, configured, ready, fixture: local && /:(3001|3011)$/.test(origin), blocked, busy, error,
    expiresAt: session?.expiresAt,
    email: typeof session?.email === 'string' ? session.email : undefined,
    resetError: () => setError(''),
    resetStorage: () => run(clearLocal),
    authenticate: (mode: Mode, email: string, password: string) =>
      run(async () => setSession(await service.authenticate(mode, email, password))),
    signOut: () => end(),
    removeAccount: (password: string) => end(password),
  }
}

export type Account = ReturnType<typeof useSession>
