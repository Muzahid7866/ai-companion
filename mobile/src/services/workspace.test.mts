import { test, type TestContext } from 'node:test'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { fixture } from '../../fixture/auth.mts'
import { ApiError, createApi } from './api.ts'
import { emptyDrafts, updateDraft } from './drafts.ts'

test('drafts stay separate and late responses cannot erase new text', () => {
  let state = updateDraft(emptyDrafts, { key: 'coach', text: 'Interview' })
  state = updateDraft(state, { key: 'companion', text: 'Hello' })
  state = updateDraft(state, { key: 'memory', text: 'Top drawer' })
  state = updateDraft(state, { key: 'coach', text: 'Interview prep' })
  state = updateDraft(state, { key: 'coach', text: '', previous: 'Interview' })
  state = updateDraft(state, { key: 'companion', text: '', previous: 'Hello' })
  assert.deepEqual(state, { coach: 'Interview prep', memory: 'Top drawer', companion: '' })
  assert.deepEqual(emptyDrafts, { coach: '', memory: '', companion: '' })
})

const password = 'SyntheticOnly123'
const failed = (status: number) => (e: unknown) => e instanceof ApiError && e.status === status
async function setup(t: TestContext, fault = '') {
  const server = fixture(Date.now, fault).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.close() })
  const addr = server.address()
  assert.ok(addr && typeof addr !== 'string')
  const url = 'http://127.0.0.1:' + addr.port
  const guest = createApi(url, () => undefined)
  async function account(email: string, create = true, transport: typeof fetch = fetch) {
    const session = await guest[create ? 'register' : 'login'](email, password)
    return createApi(url, () => session.token, transport)
  }
  return { account, guest }
}

test('Hinglish, separate persona histories, literal search, one selected note and independent deletion', async t => {
  const { account, guest } = await setup(t)
  const a = await account('one@example.test')
  const b = await account('two@example.test')
  const note = await a.addNote('Keys in the top drawer %_')
  const reopened = await account('one@example.test', false)
  assert.deepEqual((await reopened.notes('KEYS')).items, [note])
  assert.equal((await reopened.notes('%_')).items.length, 1)
  assert.deepEqual((await b.notes()).items, [])
  await assert.rejects(b.deleteNote(note.id), failed(404))
  await assert.rejects(b.chat('coach', 'hello', note.id), failed(404))
  await assert.rejects(guest.notes(), failed(401))
  const turn = await a.chat('companion', 'Aaj kya karun?')
  assert.match(turn.assistant.text, /Aaj/)
  assert.deepEqual((await reopened.messages('companion')).items, [turn.user, turn.assistant])
  assert.deepEqual((await b.messages('companion')).items, [])
  assert.deepEqual((await a.messages('coach')).items, [])
  assert.ok((await a.chat('coach', 'Where?', note.id)).assistant.text.includes(note.text))
  assert.ok(!(await a.chat('coach', 'Again?')).assistant.text.includes(note.text))
  await a.clearChat('companion')
  assert.equal((await a.notes()).items.length, 1)
  await a.deleteNote(note.id)
  assert.deepEqual((await a.notes('keys')).items, [])
  assert.equal((await a.messages('coach')).items.length, 4)
  await a.addNote('Delete with account')
  await a.removeAccount(password)
  await assert.rejects(reopened.notes(), failed(401))
  const fresh = await account('one@example.test')
  assert.deepEqual((await fresh.notes()).items, [])
  assert.deepEqual((await fresh.messages('coach')).items, [])
})

test('invalid input, quota and outage never append a partial turn, latest 50 in order', async t => {
  const a = await (await setup(t)).account('limit@example.test')
  await assert.rejects(a.chat('coach', '/outage'), failed(503))
  await assert.rejects(a.chat('coach', '/quota'), failed(429))
  await assert.rejects(a.chat('coach', 'x'.repeat(2001)), failed(400))
  await assert.rejects(a.addNote('x'.repeat(501)), failed(400))
  assert.deepEqual((await a.messages('coach')).items, [])
  for (let i = 0; i < 26; i++) await a.chat('coach', String(i))
  const history = (await a.messages('coach')).items
  assert.equal(history.length, 50)
  assert.equal(history[0].text, '1')
  assert.equal(history[48].text, '25')
})

// Minimal synthetic movie header, no microphone or recorded speech.
function audio(seconds: number, bytes = 80) {
  const data = Buffer.alloc(bytes)
  data.write('ftyp', 4)
  data.write('mvhd', 20)
  data.writeUInt32BE(1000, 36)
  data.writeUInt32BE(seconds * 1000, 40)
  return new Blob([data], { type: 'audio/mp4' })
}

test('multipart voice bounds, sample MP3, owned note and text-only history', async t => {
  const { account } = await setup(t)
  const a = await account('voice@example.test')
  const n = await a.addNote('Use once')
  await assert.rejects(a.voice('coach', audio(31)), failed(400))
  await assert.rejects(a.voice('coach', audio(5, 5242881)), failed(413))
  await assert.rejects(a.voice('coach', audio(3), 'missing'), failed(404))
  const reply = await a.voice('coach', audio(30), n.id)
  assert.match(reply.user.text, /Sample transcript/)
  assert.equal(Buffer.from(reply.audioBase64, 'base64')[0], 255)
  assert.deepEqual((await a.messages('coach')).items, [reply.user, reply.assistant])
})

test('voice quota, provider outage and aborted request leave no history', async t => {
  for (const [fault, status] of [['quota', 429], ['outage', 503]] as const) {
    const a = await (await setup(t, fault)).account('demo@example.test')
    await assert.rejects(a.voice('coach', audio(5)), failed(status))
    assert.deepEqual((await a.messages('coach')).items, [])
  }
  const controller = new AbortController()
  let attempts = 0
  const a = await (await setup(t, 'timeout')).account('demo@example.test', true, (url, init) => {
    if (init?.method !== 'POST') return fetch(url, init)
    attempts++
    return fetch(url, { ...init, signal: controller.signal })
  })
  const pending = a.voice('companion', audio(2))
  setTimeout(() => controller.abort(), 100)
  await assert.rejects(pending, { name: 'AbortError' })
  assert.equal(attempts, 1)
  assert.deepEqual((await a.messages('companion')).items, [])
})
