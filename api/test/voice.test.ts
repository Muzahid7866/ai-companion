import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, test } from 'node:test'
import request, { type Response } from 'supertest'
import { createApp } from '../src/app.ts'
import { mp4DurationSeconds } from '../src/lib/mp4.ts'
import type { AiProvider, ReplyRequest } from '../src/providers/ai/port.ts'
import type { SpeechProvider } from '../src/providers/speech/port.ts'
import { openTestDatabase } from './database.ts'

const pool = await openTestDatabase()
after(() => pool.end())

const config = { SESSION_TTL_HOURS: 24, LOGIN_MAX_ATTEMPTS: 5, LOGIN_WINDOW_MINUTES: 15 }
const app = createApp(pool, config)
type App = typeof app

const box = (type: string, ...parts: Buffer[]) => {
  const body = Buffer.concat(parts)
  const header = Buffer.alloc(8)
  header.writeUInt32BE(8 + body.length)
  header.write(type, 4, 'latin1')
  return Buffer.concat([header, body])
}

/** A synthetic M4A: ftyp, a moov with only its movie header, and `padding` bytes of fake audio. */
function m4a(seconds: number, padding = 1000): Buffer {
  const mvhd = Buffer.alloc(100)
  mvhd.writeUInt32BE(1000, 12) // timescale: 1000 units per second
  mvhd.writeUInt32BE(Math.round(seconds * 1000), 16)
  return Buffer.concat([box('ftyp', Buffer.from('M4A \0\0\0\0isomM4A ', 'latin1')),
    box('moov', box('mvhd', mvhd)), box('mdat', Buffer.alloc(padding))])
}

let counter = 0
async function person(server: App = app) {
  const email = `voice${++counter}@example.test`
  const { token } = (await request(server).post('/v1/register').send({ email, password: 'fictional-pass-1' })).body
  const id: string = (await pool.query('SELECT id FROM users WHERE email = $1', [email])).rows[0].id
  return { token, id }
}

type Upload = { audio?: Buffer; type?: string; fields?: Record<string, string> }
function voice(server: App, token: string, { audio = m4a(5), type = 'audio/mp4', fields = { persona: 'coach' } }: Upload = {}) {
  const call = request(server).post('/v1/voice').set('Authorization', `Bearer ${token}`)
  for (const [name, value] of Object.entries(fields)) call.field(name, value)
  return call.attach('audio', audio, { filename: 'voice.m4a', contentType: type })
}
const countMessages = async (ownerId: string): Promise<number> =>
  (await pool.query('SELECT count(*)::int AS n FROM messages WHERE owner_id = $1', [ownerId])).rows[0].n

function assertError(response: Response, status: number, code: string) {
  assert.equal(response.status, status)
  assert.deepEqual(Object.keys(response.body), ['error'])
  assert.equal(response.body.error.code, code)
}

test('the duration is read from the MP4 movie header', () => {
  assert.equal(mp4DurationSeconds(m4a(12.5)), 12.5)
  assert.equal(mp4DurationSeconds(Buffer.from('not an mp4 file at all')), undefined)
  assert.equal(mp4DurationSeconds(Buffer.alloc(0)), undefined)
})

test('a voice note returns the transcript, the reply and MP3 audio, and saves only text', async () => {
  const me = await person()
  const response = await voice(app, me.token)
  assert.equal(response.status, 201)
  assert.deepEqual(Object.keys(response.body).sort(), ['assistant', 'audioBase64', 'user'])
  assert.equal(response.body.user.role, 'user')
  assert.match(response.body.user.text, /^\[Demo transcript\]/)
  assert.equal(response.body.assistant.text, '[Demo] Aaj ka goal kya hai?')
  const mp3 = await readFile(new URL('../src/providers/speech/demo-reply.mp3', import.meta.url))
  assert.deepEqual(Buffer.from(response.body.audioBase64, 'base64'), mp3)

  const history = await request(app).get('/v1/messages?persona=coach').set('Authorization', `Bearer ${me.token}`)
  assert.deepEqual(history.body.items, [response.body.user, response.body.assistant])
  const columns = (await pool.query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'messages'`)).rows
  assert.ok(columns.every(row => !/audio/.test(row.column_name)), 'no audio is stored')
})

test('the model gets the transcript and the selected note, and the speaker gets the reply', async () => {
  const calls: ReplyRequest[] = []
  const spoken: string[] = []
  const ai: AiProvider = { name: 'spy', reply: async request => { calls.push(request); return 'Top drawer dekho' } }
  const speech: SpeechProvider = {
    name: 'spy', transcribe: async () => '  Meri keys kahan hain?  ', synthesize: async text => { spoken.push(text); return Buffer.from('mp3') },
  }
  const server = createApp(pool, config, { ai, speech })
  const me = await person(server)
  const note = (await request(server).post('/v1/memories').set('Authorization', `Bearer ${me.token}`).send({ text: 'Keys in the top drawer' })).body.id
  const response = await voice(server, me.token, { fields: { persona: 'companion', memoryId: note } })
  assert.equal(response.status, 201)
  assert.equal(response.body.user.text, 'Meri keys kahan hain?')
  assert.deepEqual([calls[0]?.text, calls[0]?.note, calls[0]?.persona], ['Meri keys kahan hain?', 'Keys in the top drawer', 'companion'])
  assert.deepEqual(spoken, ['Top drawer dekho'])
  assert.equal(response.body.audioBase64, Buffer.from('mp3').toString('base64'))
})

test('recordings over 30 seconds or 5 MiB are refused', async () => {
  const me = await person()
  assert.equal((await voice(app, me.token, { audio: m4a(30) })).status, 201)
  assertError(await voice(app, me.token, { audio: m4a(31) }), 400, 'INVALID_INPUT')
  assertError(await voice(app, me.token, { audio: m4a(10, 5 * 1024 * 1024) }), 413, 'TOO_LARGE')
  assert.equal(await countMessages(me.id), 2)
})

test('voice input is validated', async () => {
  const me = await person()
  const bad: Upload[] = [
    { type: 'audio/mpeg' },
    { audio: Buffer.from('not an mp4 file at all') },
    { audio: m4a(0) },
    { fields: {} },
    { fields: { persona: 'friend' } },
    { fields: { persona: 'coach', memoryId: 'note-1' } },
    { fields: { persona: 'coach', ownerId: me.id } },
  ]
  for (const upload of bad) assertError(await voice(app, me.token, upload), 400, 'INVALID_INPUT')
  const auth = { Authorization: `Bearer ${me.token}` }
  assertError(await request(app).post('/v1/voice').set(auth).field('persona', 'coach'), 400, 'INVALID_INPUT')
  assertError(await request(app).post('/v1/voice').set(auth).send({ persona: 'coach' }), 400, 'INVALID_INPUT')
  assertError(await request(app).post('/v1/voice').set(auth).field('persona', 'coach')
    .attach('audio', m4a(3), { filename: 'a.m4a', contentType: 'audio/mp4' })
    .attach('audio', m4a(3), { filename: 'b.m4a', contentType: 'audio/mp4' }), 400, 'INVALID_INPUT')
  assert.equal(await countMessages(me.id), 0)
})

test('a voice note cannot use another user\'s note', async () => {
  const [me, other] = [await person(), await person()]
  const note = (await request(app).post('/v1/memories').set('Authorization', `Bearer ${me.token}`).send({ text: 'Mine' })).body.id
  assertError(await voice(app, other.token, { fields: { persona: 'coach', memoryId: note } }), 404, 'NOT_FOUND')
  assert.equal(await countMessages(other.id), 0)
})

test('a speech outage returns 503 and saves nothing', async t => {
  t.mock.method(console, 'error', () => {})
  const outages: SpeechProvider[] = [
    { name: 'down', transcribe: async () => { throw new Error('down') }, synthesize: async () => Buffer.from('x') },
    { name: 'silent', transcribe: async () => '   ', synthesize: async () => Buffer.from('x') },
    { name: 'mute', transcribe: async () => 'Hi', synthesize: async () => Buffer.alloc(0) },
    { name: 'slow', transcribe: () => new Promise(() => {}), synthesize: async () => Buffer.from('x') },
  ]
  for (const speech of outages) {
    const server = createApp(pool, config, { speech, providerTimeoutMs: 50 })
    const me = await person(server)
    assertError(await voice(server, me.token), 503, 'PROVIDER_DOWN')
    assert.equal(await countMessages(me.id), 0)
  }
})

test('the daily provider limit covers chat and voice, and outages do not use it up', async t => {
  t.mock.method(console, 'error', () => {})
  let up = false
  const ai: AiProvider = { name: 'flaky', reply: async () => { if (!up) throw new Error('down'); return 'OK' } }
  const server = createApp(pool, config, { ai, limits: { chatCalls: 2, voiceSeconds: 300 } })
  const me = await person(server)
  const chat = () => request(server).post('/v1/chat').set('Authorization', `Bearer ${me.token}`).send({ persona: 'coach', text: 'Hi' })
  for (let i = 0; i < 3; i++) assertError(await chat(), 503, 'PROVIDER_DOWN')
  up = true
  assert.equal((await chat()).status, 201)
  assert.equal((await voice(server, me.token)).status, 201)
  assertError(await chat(), 429, 'LIMIT')
  assertError(await voice(server, me.token), 429, 'LIMIT')
  assert.equal(await countMessages(me.id), 4)
  const other = await person(server)
  assert.equal((await request(server).post('/v1/chat').set('Authorization', `Bearer ${other.token}`).send({ persona: 'coach', text: 'Hi' })).status, 201)
})

test('voice needs a valid session', async () => {
  assertError(await request(app).post('/v1/voice').field('persona', 'coach')
    .attach('audio', m4a(3), { filename: 'a.m4a', contentType: 'audio/mp4' }), 401, 'UNAUTHORIZED')
})
