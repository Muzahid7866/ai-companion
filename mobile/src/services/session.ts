import { ApiError, createApi } from './api.ts'
import type { Session } from '../types/contract'
import { emailError, passwordError } from './validation.ts'

export type Mode = 'register' | 'login'
type Vault = {
  read(): Promise<string | null>
  save(value: string): Promise<void>
  clear(): Promise<void>
}

export class StorageError extends Error {}

function valid(value: unknown): value is Session {
  if (!value || typeof value !== 'object') return false
  const { token, expiresAt } = value as Partial<Session>
  return typeof token === 'string' && !!token && token === token.trim()
    && typeof expiresAt === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(expiresAt)
    && Date.parse(expiresAt) > Date.now()
}

export function createSession(origin: string, vault: Vault, transport: typeof fetch = fetch) {
  async function clear() {
    try { await vault.clear() } catch { throw new StorageError() }
  }

  async function restore(): Promise<(Session & { email?: string }) | null> {
    let raw
    try { raw = await vault.read() } catch { throw new StorageError() }
    if (raw === null) return null
    try {
      const record = JSON.parse(raw)
      if (record?.origin === origin && valid(record.session)) return record.session
    } catch { /* Discard unreadable records. */ }
    await clear()
    return null
  }

  async function authenticate(mode: Mode, email: string, password: string) {
    if (emailError(email) || passwordError(password)) throw new Error('Invalid input')
    const api = createApi(origin, () => undefined, transport)
    const result = await api[mode](email.trim().toLowerCase(), password)
    if (!valid(result)) throw new Error('Invalid session')
    const session = { token: result.token, expiresAt: result.expiresAt, email: email.trim().toLowerCase() }
    try { await vault.save(JSON.stringify({ origin, session })) }
    catch { throw new StorageError() }
    return session
  }

  async function end(session: Session, password?: string) {
    if (password !== undefined && passwordError(password)) throw new Error('Invalid password')
    const api = createApi(origin, () => session.token, transport)
    try {
      if (!valid(session)) throw new ApiError(401, 'UNAUTHORIZED', 'Expired')
      if (password === undefined) await api.logout()
      else await api.removeAccount(password)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) await clear()
      throw error
    }
    await clear()
  }

  return { restore, authenticate, end, clear }
}
