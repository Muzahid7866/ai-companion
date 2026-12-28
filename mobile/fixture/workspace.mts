import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import type { Message, Note, Persona } from '../src/types/contract.ts'

const sample = readFileSync(join(import.meta.dirname, 'reply.mp3')).toString('base64')
export const makeWorkspace = () => ({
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
  if (path === '/v1/memories' && method === 'GET') {
    const query = (url.searchParams.get('q') ?? '').toLowerCase()
    return send(200, { items: space.notes.filter(note => note.text.toLowerCase().includes(query)) })
  }
  if (path === '/v1/memories' && method === 'POST') {
    if (!keys('text') || !text(data.text, 500)) return invalid()
    const note = entry(data.text)
    space.notes.unshift(note)
    return send(201, note)
  }
  if (method === 'DELETE' && path.startsWith('/v1/memories/')) {
    const index = space.notes.findIndex(n => n.id === path.slice('/v1/memories/'.length))
    if (index < 0) return missing()
    space.notes.splice(index, 1)
    return send(204)
  }
  const persona = path === '/v1/messages' ? url.searchParams.get('persona') : data.persona
  if (persona !== 'companion' && persona !== 'coach') return invalid()
  const history = space[persona]
  if (path === '/v1/messages') {
    if (method === 'GET') return send(200, { items: history.slice(-50) })
    if (method === 'DELETE') {
      history.length = 0
      return send(204)
    }
  }
  const voice = path === '/v1/voice'
  if (method !== 'POST' || (!voice && path !== '/v1/chat')) return missing()
  if (voice && (!duration || duration > 30 || duration < 0)) return invalid()
  const prompt = voice ? '[Sample transcript] What should I focus on?' : data.text
  if (!keys('persona', 'memoryId', ...(voice ? [] : ['text'])) || !text(prompt, 2000)) return invalid()
  const note = space.notes.find(n => n.id === data.memoryId)
  if ('memoryId' in data && !note) return missing()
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
    : note ? 'Selected note: ' + note.text
    : /\b(aaj|kya|kaise|hai|kal)\b/i.test(prompt)
      ? persona === 'coach' ? 'Aaj ka ek chhota goal kya hai?' : 'Aaj ka din kaisa raha?'
      : replies[persona]
  const user = { ...entry(prompt), role: 'user' as const }
  const assistant = { ...entry(answer), role: 'assistant' as const }
  history.push(user, assistant)
  send(201, { user, assistant, ...(voice ? { audioBase64: sample } : {}) })
}
