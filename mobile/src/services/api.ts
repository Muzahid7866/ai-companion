import type { Persona, Session, Message, MessagePage, FoundMessage, Feedback, Turn, Note, NoteChange, Items, Mood, SavedMood,
  MoodSummary, Habit, HabitInfo, HabitInput, FocusSession, FocusSummary, Period, Review, Goal, GoalInput, GoalChange, Step, Settings, Usage, SignIn } from '../types/contract'
import { categories, habitIcons, lengths, replyLanguages, tones } from '../types/contract.ts'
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
const flag = (value: unknown) => value === undefined || typeof value === 'boolean'
const oneOf = (options: readonly unknown[], value: unknown) => options.includes(value)
const count = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0
const day = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
const written = (v: unknown): v is Record<string, unknown> => record(v) && text(v.id) && text(v.text) && date(v.createdAt)
const note: Check<Note> = (v): v is Note =>
  written(v) && flag(v.pinned) && oneOf([undefined, ...categories], v.category)
const message: Check<Message> = (v): v is Message =>
  written(v) && oneOf(['user', 'assistant'], v.role) && flag(v.starred) && oneOf([undefined, null, 'up', 'down'], v.feedback)
const found: Check<FoundMessage> = (v): v is FoundMessage => message(v) && 'persona' in v && oneOf(['companion', 'coach'], v.persona)
const page: Check<MessagePage> = (v): v is MessagePage => list(message)(v) && flag((v as MessagePage).hasMore)
const mood: Check<Mood> = (v): v is Mood =>
  record(v) && day(v.day) && oneOf([1, 2, 3, 4, 5], v.mood) && typeof v.note === 'string' && date(v.updatedAt)
const savedMood: Check<SavedMood> = (v): v is SavedMood => record(v) && mood(v.entry) && (v.support === null || text(v.support))
const average = (value: unknown) => value === null || typeof value === 'number' && value >= 1 && value <= 5
const moodSummary: Check<MoodSummary> = (v): v is MoodSummary =>
  record(v) && day(v.day) && count(v.streak) && count(v.total) && average(v.average7) && average(v.average30) &&
  Array.isArray(v.counts30) && v.counts30.length === 5 && v.counts30.every(count)
const step: Check<Step> = (v): v is Step => record(v) && text(v.id) && text(v.text) && typeof v.done === 'boolean'
const goal: Check<Goal> = (v): v is Goal =>
  record(v) && text(v.id) && text(v.title) && typeof v.details === 'string' && oneOf(['active', 'done', 'archived'], v.status) &&
  (v.targetDate === null || day(v.targetDate)) && date(v.createdAt) && (v.completedAt === null || date(v.completedAt)) &&
  Array.isArray(v.steps) && v.steps.every(step)
const habitInfo: Check<HabitInfo> = (v): v is HabitInfo =>
  record(v) && text(v.id) && text(v.title) && oneOf(habitIcons, v.icon) && date(v.createdAt)
const week = (value: unknown, check: (item: unknown) => boolean) => Array.isArray(value) && value.length === 7 && value.every(check)
const habit: Check<Habit> = (v): v is Habit =>
  record(v) && habitInfo(v) && 'streak' in v && count(v.streak) && 'best' in v && count(v.best) && 'total' in v && count(v.total) &&
  'week' in v && week(v.week, done => typeof done === 'boolean')
const focusSession: Check<FocusSession> = (v): v is FocusSession =>
  record(v) && text(v.id) && day(v.day) && count(v.minutes) && date(v.createdAt)
const focusSummary: Check<FocusSummary> = (v): v is FocusSummary =>
  record(v) && day(v.day) && count(v.streak) && count(v.totalMinutes) && count(v.totalSessions) && week(v.week, count)
const period: Check<Period> = (v): v is Period => record(v) && average(v.moodAverage) &&
  [v.checkIns, v.habitsDone, v.focusMinutes, v.goalsDone, v.notesSaved, v.messagesSent].every(count)
const review: Check<Review> = (v): v is Review =>
  record(v) && day(v.from) && day(v.to) && period(v.current) && period(v.previous)
const settings: Check<Settings> = (v): v is Settings =>
  record(v) && oneOf(lengths, v.replyLength) && oneOf(replyLanguages, v.replyLanguage) && oneOf(tones, v.replyTone)
const allowance = (v: unknown) => record(v) && count(v.used) && count(v.limit)
const usage: Check<Usage> = (v): v is Usage => record(v) && allowance(v.chatCalls) && allowance(v.voiceSeconds) && date(v.resetsAt)
const signIn: Check<SignIn> = (v): v is SignIn =>
  record(v) && text(v.id) && date(v.createdAt) && date(v.expiresAt) && typeof v.current === 'boolean'
const copy: Check<Record<string, unknown>> = (v): v is Record<string, unknown> => record(v) && date(v.exportedAt)
const turn: Check<Turn> = (v): v is Turn =>
  record(v) && message(v.user) && v.user.role === 'user' &&
  message(v.assistant) && v.assistant.role === 'assistant' && v.user.id !== v.assistant.id &&
  (v.suggestion === undefined || text(v.suggestion))
// The server may deliver a saved safety response as text when speech synthesis fails.
const voiceReply: Check<VoiceReply> = (v): v is VoiceReply =>
  record(v) && (v.audioBase64 === '' || text(v.audioBase64)) && turn(v)
const empty: Check<void> = (v): v is void => v === undefined
function list<T>(check: Check<T>): Check<Items<T>> {
  return (v): v is Items<T> => record(v) && Array.isArray(v.items) && v.items.every(check)
}

const statuses: Record<string, number> = { INVALID_INPUT: 400, UNAUTHORIZED: 401, NOT_FOUND: 404, LIMIT: 429, INTERNAL: 500, PROVIDER_DOWN: 503 }

/** Reads one JSON object per line and returns the turn from the last one. A cut-off answer gives null. */
async function readTurn(response: Response, onText: (text: string) => void): Promise<unknown> {
  let last: unknown = null
  function line(bytes: Uint8Array) {
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes))
    if (!record(value)) return
    if (value.type === 'text' && typeof value.text === 'string') onText(value.text)
    else if (value.type === 'done') last = value.turn
    else if (value.type === 'error') {
      const code = record(value.error) && text(value.error.code) ? value.error.code : 'UNKNOWN'
      throw new ApiError(statuses[code] ?? 500, code, 'Request failed')
    }
  }
  const reader = response.body?.getReader()
  if (!reader) return null
  // Only whole lines are decoded, so a character split between two chunks stays intact.
  let waiting = new Uint8Array(0)
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) return last
      const joined = new Uint8Array(waiting.length + value.length)
      joined.set(waiting)
      joined.set(value, waiting.length)
      let start = 0
      for (let end = joined.indexOf(10); end >= 0; end = joined.indexOf(10, start)) {
        if (end > start) line(joined.subarray(start, end))
        start = end + 1
      }
      waiting = joined.slice(start)
    }
  } catch (error) {
    if (error instanceof ApiError) throw error
    return null
  }
}

export function createApi(base: string, token: () => string | undefined, transport: typeof fetch = fetch, timeoutMs = 20000) {
  const origin = base.replace(/\/+$/, '')
  if (!/^(?:https:\/\/[a-z0-9.-]+|http:\/\/(?:localhost|127\.0\.0\.1|10\.0\.2\.2))(?::\d+)?$/i.test(origin)) {
    throw new Error('Use HTTPS or a local development origin without /v1.')
  }

  async function request<T>(route: string, method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', status: number, check: Check<T>, data?: unknown,
    onText?: (text: string) => void): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' }
    const auth = token()
    if (auth) headers.Authorization = 'Bearer ' + auth
    const multipart = data instanceof FormData
    if (data !== undefined && !multipart) headers['Content-Type'] = 'application/json'
    const controller = new AbortController()
    let open = true
    async function send() {
      const response = await transport(origin + '/v1' + route, {
        method, headers, signal: controller.signal,
        ...(data === undefined ? {} : { body: multipart ? data : JSON.stringify(data) }),
      })
      // A rejected session must be cleared even if the error body never arrives.
      if (response.status === 401) throw new ApiError(401, 'UNAUTHORIZED', 'Sign in again')
      const body: unknown = response.status === 204 ? undefined
        : onText && response.ok ? await readTurn(response, piece => { if (open) onText(piece) })
        : await response.json().catch(() => null)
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
    finally { open = false; clearTimeout(timer) }
  }

  // Each signed-in client outlives its screens. Reopening a tab must not read
  // stale history or submit the same draft while the first write is pending.
  type Channel = Persona | 'notes' | 'profile' | 'customers' | 'moods' | 'goals' | 'habits' | 'focus' | 'settings' | 'security'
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

  const habitPath = (id: string) => '/habits/' + encodeURIComponent(id)
  const goalPath = (id: string) => '/goals/' + encodeURIComponent(id)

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
    changePassword: (currentPassword: string, newPassword: string) =>
      write('security', () => request('/me/password', 'PUT', 204, empty, { currentPassword, newPassword })),
    signIns: () => read('security', () => request('/sessions', 'GET', 200, list(signIn))),
    endSignIn: (id: string) => write('security', () => request('/sessions/' + encodeURIComponent(id), 'DELETE', 204, empty)),
    endOtherSignIns: () => write('security', () => request('/sessions', 'DELETE', 204, empty)),
    exportData: () => request('/me/export', 'GET', 200, copy),
    settings: () => read('settings', () => request('/settings', 'GET', 200, settings)),
    saveSettings: (value: Settings) => write('settings', () => request('/settings', 'PUT', 200, settings, value)),
    usage: () => request('/usage', 'GET', 200, usage),
    moods: (from: string, to: string) =>
      read('moods', () => request('/moods?from=' + from + '&to=' + to, 'GET', 200, list(mood))),
    moodSummary: (today: string) => read('moods', () => request('/moods/summary?day=' + today, 'GET', 200, moodSummary)),
    saveMood: (on: string, value: number, words: string) =>
      write('moods', () => request('/moods/' + on, 'PUT', 200, savedMood, { mood: value, note: words })),
    deleteMood: (on: string) => write('moods', () => request('/moods/' + on, 'DELETE', 204, empty)),
    habits: (today: string) => read('habits', () => request('/habits?day=' + today, 'GET', 200, list(habit))),
    addHabit: (input: HabitInput) => write('habits', () => request('/habits', 'POST', 201, habitInfo, input)),
    changeHabit: (id: string, change: Partial<HabitInput>) =>
      write('habits', () => request(habitPath(id), 'PATCH', 200, habitInfo, change)),
    deleteHabit: (id: string) => write('habits', () => request(habitPath(id), 'DELETE', 204, empty)),
    markHabit: (id: string, on: string, done: boolean) =>
      write('habits', () => request(habitPath(id) + '/days/' + on, done ? 'PUT' : 'DELETE', 204, empty)),
    focusSummary: (today: string) => read('focus', () => request('/focus/summary?day=' + today, 'GET', 200, focusSummary)),
    saveFocus: (on: string, minutes: number) =>
      write('focus', () => request('/focus', 'POST', 201, focusSession, { day: on, minutes })),
    /** offset is minutes ahead of UTC, 330 in India. */
    review: (today: string, offset: number) =>
      request('/review?day=' + today + '&offset=' + offset, 'GET', 200, review),
    goals: () => read('goals', () => request('/goals', 'GET', 200, list(goal))),
    addGoal: (input: GoalInput) => write('goals', () => request('/goals', 'POST', 201, goal, input)),
    changeGoal: (id: string, change: GoalChange) => write('goals', () => request(goalPath(id), 'PATCH', 200, goal, change)),
    deleteGoal: (id: string) => write('goals', () => request(goalPath(id), 'DELETE', 204, empty)),
    addStep: (id: string, words: string) => write('goals', () => request(goalPath(id) + '/steps', 'POST', 201, goal, { text: words })),
    changeStep: (id: string, stepId: string, change: { text?: string; done?: boolean }) =>
      write('goals', () => request(goalPath(id) + '/steps/' + encodeURIComponent(stepId), 'PATCH', 200, goal, change)),
    deleteStep: (id: string, stepId: string) =>
      write('goals', () => request(goalPath(id) + '/steps/' + encodeURIComponent(stepId), 'DELETE', 200, goal)),
    messages: (persona: Persona, before?: string) => read(persona, () =>
      request('/messages?persona=' + persona + (before ? '&before=' + encodeURIComponent(before) : ''), 'GET', 200, page)),
    searchMessages: (persona: Persona, q: string, starred: boolean) => read(persona, () =>
      request('/messages/search?persona=' + persona + (q ? '&q=' + encodeURIComponent(q) : '') + (starred ? '&starred=true' : ''),
        'GET', 200, list(found))),
    changeMessage: (persona: Persona, id: string, change: { starred?: boolean; feedback?: Feedback }) =>
      write(persona, () => request('/messages/' + encodeURIComponent(id), 'PATCH', 200, message, change)),
    deleteMessage: (persona: Persona, id: string) =>
      write(persona, () => request('/messages/' + encodeURIComponent(id), 'DELETE', 204, empty)),
    clearChat: (persona: Persona) => write(persona, () => request('/messages?persona=' + persona, 'DELETE', 204, empty)),
    /** With onText the reply also arrives piece by piece. The returned turn has the final text. */
    chat: (persona: Persona, text: string, memoryId?: string, goalId?: string, onText?: (text: string) => void) =>
      write(persona, async () => {
        const data = { persona, text, ...(memoryId ? { memoryId } : {}), ...(goalId ? { goalId } : {}) }
        if (onText) {
          try { return await request('/chat/stream', 'POST', 200, turn, data, onText) }
          catch (e) {
            // With nothing attached, 404 only means a server older than contract 0.5. It has saved nothing.
            if (!(e instanceof ApiError && e.status === 404) || memoryId || goalId) throw e
          }
        }
        return request('/chat', 'POST', 201, turn, data)
      }),
    voice: (persona: Persona, audio: AudioFile, memoryId?: string, goalId?: string) => {
      const form = new FormData()
      form.append('persona', persona)
      if (memoryId) form.append('memoryId', memoryId)
      if (goalId) form.append('goalId', goalId)
      form.append('audio', audio as Blob)
      return write(persona, () => request('/voice', 'POST', 201, voiceReply, form))
    },
    notes: (q = '') => read('notes', () => request('/memories' + (q ? '?q=' + encodeURIComponent(q) : ''), 'GET', 200, list(note))),
    addNote: (text: string, category?: Note['category']) =>
      write('notes', () => request('/memories', 'POST', 201, note, { text, ...(category ? { category } : {}) })),
    changeNote: (id: string, change: NoteChange) =>
      write('notes', () => request('/memories/' + encodeURIComponent(id), 'PATCH', 200, note, change)),
    deleteNote: (id: string) => write('notes', () => request('/memories/' + encodeURIComponent(id), 'DELETE', 204, empty)),
  }
}
