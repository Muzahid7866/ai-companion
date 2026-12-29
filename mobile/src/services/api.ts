import type { Persona, Session, Message, Turn, Note, Items } from '../types/contract'
import { cleanDetails, isDirectory, isEntry, isProfile, type Details } from './profile.ts'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

type Check<T> = (value: unknown) => value is T
type VoiceReply = Turn & { audioBase64: string }
type AudioFile = Blob | { bytes: () => Promise<Uint8Array>; name: string; type: 'audio/mp4' }

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}
function date(value: unknown): value is string {
  return text(value) && value.endsWith('Z') && Number.isFinite(Date.parse(value))
}
const session: Check<Session> = (v): v is Session => record(v) && text(v.token) && date(v.expiresAt)
const note: Check<Note> = (v): v is Note => record(v) && text(v.id) && text(v.text) && date(v.createdAt)
const message: Check<Message> = (v): v is Message =>
  record(v) && (v.role === 'user' || v.role === 'assistant') && note(v)
const turn: Check<Turn> = (v): v is Turn =>
  record(v) && message(v.user) && v.user.role === 'user' &&
  message(v.assistant) && v.assistant.role === 'assistant' && v.user.id !== v.assistant.id
// The server may deliver a saved safety response as text when speech synthesis fails.
const voiceReply: Check<VoiceReply> = (v): v is VoiceReply =>
  record(v) && (v.audioBase64 === '' || text(v.audioBase64)) && turn(v)
const empty: Check<void> = (v): v is void => v === undefined
function list<T>(check: Check<T>): Check<Items<T>> {
  return (v): v is Items<T> => record(v) && Array.isArray(v.items) && v.items.every(check)
}

export function createApi(base: string, token: () => string | undefined, transport: typeof fetch = fetch, timeoutMs = 20000) {
  const origin = base.replace(/\/+$/, '')
  if (!/^(?:https:\/\/[a-z0-9.-]+|http:\/\/(?:localhost|127\.0\.0\.1|10\.0\.2\.2))(?::\d+)?$/i.test(origin)) {
    throw new Error('Use HTTPS or a local development origin without /v1.')
  }

  async function request<T>(route: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE', status: number, check: Check<T>, data?: unknown): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' }
    const auth = token()
    if (auth) headers.Authorization = 'Bearer ' + auth
    const multipart = data instanceof FormData
    if (data !== undefined && !multipart) headers['Content-Type'] = 'application/json'
    const controller = new AbortController()
    async function send() {
      const response = await transport(origin + '/v1' + route, {
        method, headers, signal: controller.signal,
        ...(data === undefined ? {} : { body: multipart ? data : JSON.stringify(data) }),
      })
      // A rejected session must be cleared even if the error body never arrives.
      if (response.status === 401) throw new ApiError(401, 'UNAUTHORIZED', 'Sign in again')
      const body: unknown = response.status === 204 ? undefined : await response.json().catch(() => null)
      if (!response.ok) {
        const error = record(body) && record(body.error) ? body.error : {}
        throw new ApiError(response.status, text(error.code) ? error.code : 'UNKNOWN', 'Request failed')
      }
      if (response.status !== status || !check(body)) {
        throw new ApiError(502, 'INVALID_RESPONSE', 'Unexpected server response')
      }
      return body
    }
    // Bound response parsing too, even on native transports that ignore abort.
    let timer: ReturnType<typeof setTimeout> | undefined
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new ApiError(408, 'TIMEOUT', 'Request timed out'))
        controller.abort()
      }, timeoutMs)
    })
    try { return await Promise.race([send(), deadline]) }
    finally { clearTimeout(timer) }
  }

  // Each signed-in client outlives its screens. Reopening a tab must not read
  // stale history or submit the same draft while the first write is pending.
  type Channel = Persona | 'notes' | 'profile' | 'customers'
  const pending = new Map<Channel, Promise<void>>()
  async function write<T>(key: Channel, perform: () => Promise<T>) {
    if (pending.has(key)) throw new ApiError(409, 'WRITE_PENDING', 'Request already in progress')
    const result = perform()
    pending.set(key, result.then(() => {}, () => {}))
    try { return await result }
    finally { pending.delete(key) }
  }
  async function read<T>(key: Channel, perform: () => Promise<T>) {
    const previous = pending.get(key)
    if (previous) await previous
    return perform()
  }

  return {
    register: (email: string, password: string) => request('/register', 'POST', 201, session, { email, password }),
    login: (email: string, password: string) => request('/login', 'POST', 200, session, { email, password }),
    logout: () => request('/session', 'DELETE', 204, empty),
    profile: () => read('profile', () => request('/me', 'GET', 200, isProfile)),
    saveProfile: (details: Details) =>
      write('profile', () => request('/me', 'PUT', 200, isProfile, cleanDetails(details))),
    customers: (query = '', offset = 0) => read('customers', () => request('/admin/customers?offset=' + offset +
      (query.trim() ? '&q=' + encodeURIComponent(query.trim()) : ''), 'GET', 200, isDirectory)),
    addCustomer: (email: string, details: Details) => write('customers', () =>
      request('/admin/customers', 'POST', 201, isEntry, { email: email.trim().toLowerCase(), ...cleanDetails(details) })),
    editCustomer: (id: string, details: Details) => write('customers', () =>
      request('/admin/customers/' + encodeURIComponent(id), 'PUT', 200, isEntry, cleanDetails(details))),
    removeAccount: (password: string) => request('/me', 'DELETE', 204, empty, { password }),
    messages: (persona: Persona) => read(persona, () => request('/messages?persona=' + persona, 'GET', 200, list(message))),
    clearChat: (persona: Persona) => write(persona, () => request('/messages?persona=' + persona, 'DELETE', 204, empty)),
    chat: (persona: Persona, text: string, memoryId?: string) =>
      write(persona, () => request('/chat', 'POST', 201, turn, { persona, text, ...(memoryId ? { memoryId } : {}) })),
    voice: (persona: Persona, audio: AudioFile, memoryId?: string) => {
      const form = new FormData()
      form.append('persona', persona)
      if (memoryId) form.append('memoryId', memoryId)
      form.append('audio', audio as Blob)
      return write(persona, () => request('/voice', 'POST', 201, voiceReply, form))
    },
    notes: (q = '') => read('notes', () => request('/memories' + (q ? '?q=' + encodeURIComponent(q) : ''), 'GET', 200, list(note))),
    addNote: (text: string) => write('notes', () => request('/memories', 'POST', 201, note, { text })),
    deleteNote: (id: string) => write('notes', () => request('/memories/' + encodeURIComponent(id), 'DELETE', 204, empty)),
  }
}
