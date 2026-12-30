import { tracker } from './tracker.mts'
import { habits } from './habits.mts'
﻿import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { categories, lengths, tones, replyLanguages } from '../src/types/contract.ts'
import type { FocusSession, HabitInfo, Message, Note, Persona, Goal, Mood, Settings } from '../src/types/contract.ts'

const sample = readFileSync(join(import.meta.dirname, 'reply.mp3')).toString('base64')
export const makeWorkspace = () => ({
  moods: [] as Mood[], goals: [] as Goal[], habits: [] as Array<HabitInfo & { days: string[] }>, focus: [] as FocusSession[],
  settings: { replyLength: 'short', replyLanguage: 'auto', replyTone: 'balanced' } as Settings,
  usage: { day: '', chat: 0, voice: 0 },
  companion: [] as Message[], coach: [] as Message[], notes: [] as Note[],
})
type Space = ReturnType<typeof makeWorkspace>
function text(value: unknown, max: number): value is string {
  return typeof value === 'string' && !!value && value.trim() === value && [...value].length <= max
}
function entry(value: string) {
  return { id: randomUUID(), text: value, createdAt: new Date().toISOString() }
}

// Read the movie header emitted by the Android MPEG-4 recorder. No file is saved.
export function durationSeconds(bytes: Buffer) {
  const pos = bytes.indexOf('mvhd')
  if (bytes.toString('ascii', 4, 8) !== 'ftyp' || pos < 4 || pos + 36 > bytes.length) return NaN
  const wide = bytes[pos + 4] === 1
  const scale = bytes.readUInt32BE(pos + (wide ? 24 : 16))
  return (wide ? Number(bytes.readBigUInt64BE(pos + 28)) : bytes.readUInt32BE(pos + 20)) / scale
}

export function workspace(space: Space, method: string, url: URL, data: Record<string, unknown>,
  duration: number | undefined, send: (status: number, body?: object) => void,
  fail: (status: number, code: string) => void, fault = '') {
  const path = url.pathname
  const invalid = () => fail(400, 'INVALID_INPUT')
  const missing = () => fail(404, 'NOT_FOUND')
  const keys = (...allowed: string[]) => Object.keys(data).every(k => allowed.includes(k))
  const query = (url.searchParams.get('q') ?? '').toLowerCase()
  const today = new Date().toISOString().slice(0, 10)
  if (space.usage.day !== today) space.usage = { day: today, chat: 0, voice: 0 }
  if (path === '/v1/usage' && method === 'GET') {
    return send(200, { chatCalls: { used: space.usage.chat, limit: 100 },
      voiceSeconds: { used: space.usage.voice, limit: 600 },
      resetsAt: new Date(Date.parse(today) + 86400000).toISOString() })
  }
  if (path === '/v1/settings') {
    if (method === 'PUT') {
      const v = data as Settings
      if (!keys('replyLength','replyLanguage','replyTone') || !lengths.includes(v.replyLength)
        || !tones.includes(v.replyTone) || !replyLanguages.includes(v.replyLanguage)) return invalid()
      space.settings = v
    } else if (method !== 'GET') return invalid()
    return send(200, space.settings)
  }
  if (path.startsWith('/v1/moods') || path.startsWith('/v1/goals')) {
    return tracker(space, method, url, data, send, fail)
  }
  if (/^\/v1\/(habits|focus|review)(\/|$)/.test(path)) return habits(space, method, url, data, send, fail)
  if (path === '/v1/memories' && method === 'GET') {
    const category = url.searchParams.get('category')
    const items = space.notes.filter(n => (!category || n.category === category) && n.text.toLowerCase().includes(query))
    return send(200, { items: items.sort((a,b) => Number(b.pinned) - Number(a.pinned)) })
  }
  if ((path === '/v1/memories' && method === 'POST') ||
      (path.startsWith('/v1/memories/') && method === 'PATCH')) {
    if (!keys('text','category','pinned') || !Object.keys(data).length ||
      ('category' in data && !categories.some(c => c === data.category)) ||
      ('pinned' in data && typeof data.pinned !== 'boolean') ||
      ('text' in data && !text(data.text, 500))) return invalid()
    if (method === 'PATCH') {
      const note = space.notes.find(n => n.id === path.slice('/v1/memories/'.length))
      if (!note) return missing()
      return send(200, Object.assign(note, data))
    }
    if (!text(data.text, 500)) return invalid()
    const note: Note = { ...entry(data.text), category: 'general', pinned: false, ...data }
    space.notes.unshift(note)
    return send(201, note)
  }
  if (method === 'DELETE' && path.startsWith('/v1/memories/')) {
    const index = space.notes.findIndex(n => n.id === path.slice('/v1/memories/'.length))
    if (index < 0) return missing()
    space.notes.splice(index, 1)
    return send(204)
  }
  if (path === '/v1/messages/search' && method === 'GET') {
    const filter = url.searchParams.get('persona')
    const starred = url.searchParams.get('starred') === 'true'
    if (!query && !starred) return invalid()
    const items = (['coach','companion'] as const).flatMap(p => filter && filter !== p ? [] :
      space[p].filter(m => (!starred || m.starred) && m.text.toLowerCase().includes(query)).map(m => ({ ...m, persona: p })))
    return send(200, { items: items.reverse().sort((a,b) => b.createdAt.localeCompare(a.createdAt)).slice(0,50) })
  }
  if (path.startsWith('/v1/messages/')) {
    for (const list of [space.coach, space.companion]) {
      const index = list.findIndex(m => m.id === path.slice('/v1/messages/'.length))
      if (index < 0) continue
      if (method === 'DELETE') {
        list.splice(index, 1)
        return send(204)
      }
      const m = list[index]
      if (method !== 'PATCH' || !keys('feedback','starred') || !Object.keys(data).length ||
        ('starred' in data && typeof data.starred !== 'boolean') ||
        ('feedback' in data && (m.role !== 'assistant' || !['up','down',null].some(f => f === data.feedback)))) return invalid()
      return send(200, Object.assign(m, data))
    }
    return missing()
  }
  const persona = path === '/v1/messages' ? url.searchParams.get('persona') : data.persona
  if (persona !== 'companion' && persona !== 'coach') return invalid()
  const history = space[persona]
  if (path === '/v1/messages') {
    if (method === 'GET') {
      const before = url.searchParams.get('before')
      const end = before === null ? history.length : history.findIndex(m => m.id === before)
      if (end < 0) return missing()
      return send(200, { items: history.slice(Math.max(0, end - 50), end), hasMore: end > 50 })
    }
    if (method === 'DELETE') {
      history.length = 0
      return send(204)
    }
  }
  const voice = path === '/v1/voice'
  if (method !== 'POST' || (!voice && path !== '/v1/chat' && path !== '/v1/chat/stream')) return missing()
  if (voice && (!duration || duration > 30 || duration < 0)) return invalid()
  const prompt = voice ? '[Sample transcript] What should I focus on?' : data.text
  if (!keys('persona', 'memoryId', 'goalId', ...(voice ? [] : ['text'])) || !text(prompt, 2000)) return invalid()
  const note = space.notes.find(n => n.id === data.memoryId)
  if ('memoryId' in data && !note) return missing()
  const goal = space.goals.find(g => g.id === data.goalId)
  if ('goalId' in data && !goal) return missing()
  const seconds = Math.ceil(duration ?? 0)
  if (voice ? space.usage.voice + seconds > 600 : space.usage.chat >= 100) return fail(429, 'LIMIT')
  if (fault === 'outage' || prompt === '/outage') return fail(503, 'PROVIDER_DOWN')
  if (fault === 'quota' || prompt === '/quota') return fail(429, 'LIMIT')
  if (fault === 'timeout' || prompt === '/timeout') {
    setTimeout(() => fail(503, 'PROVIDER_DOWN'), 22000).unref()
    return
  }
  const replies: Record<Persona, string> = {
    companion: 'I’m listening. What part of your day stands out?',
    coach: 'What is one small step you can take toward your goal today?',
  }
  const answer = voice ? 'This is a sample voice reply. What would you like to explore next?'
    : goal ? 'Selected goal: ' + goal.title + (note ? ' / Selected note: ' + note.text : '')
    : note ? 'Selected note: ' + note.text
    : /\b(aaj|kya|kaise|hai|kal)\b/i.test(prompt)
      ? persona === 'coach' ? 'Aaj ka ek chhota goal kya hai?' : 'Aaj ka din kaisa raha?'
      : replies[persona]
  if (voice) space.usage.voice += seconds
  else space.usage.chat++
  const user = { starred: false, feedback: null, ...entry(prompt), role: 'user' as const }
  const assistant = { starred: false, feedback: null, ...entry(answer), role: 'assistant' as const }
  history.push(user, assistant)
  // Same rule as the backend's mock: "Yaad rakhna ..." or "Remember ..." offers a note.
  const fact = voice ? undefined : /^(?:yaad rakhna|remember)(?: ki| that)?[\s:,]+(.+)/i.exec(prompt)?.[1]
  const known = fact && space.notes.some(n => n.text.toLowerCase().includes(fact.toLowerCase()))
  const suggestion = fact && !known ? { suggestion: fact } : {}
  send(201, { user, assistant, ...suggestion, ...(voice ? { audioBase64: sample } : {}) })
}
