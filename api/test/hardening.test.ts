import assert from 'node:assert/strict'
import { once } from 'node:events'
import net, { type AddressInfo } from 'node:net'
import { after, test } from 'node:test'
import request, { type Response } from 'supertest'
import { createApp } from '../src/app.ts'
import { CRISIS_REPLY, isCrisis } from '../src/lib/crisis.ts'
import { mockDownAiProvider } from '../src/providers/ai/mock.ts'
import type { AiProvider } from '../src/providers/ai/port.ts'
import { mockDownSpeechProvider } from '../src/providers/speech/mock.ts'
import type { SpeechProvider } from '../src/providers/speech/port.ts'
import { openTestDatabase } from './database.ts'

const pool = await openTestDatabase()
after(() => pool.end())

const config = { SESSION_TTL_HOURS: 24, LOGIN_MAX_ATTEMPTS: 5, LOGIN_WINDOW_MINUTES: 15 }
const app = createApp(pool, config)
type App = typeof app
const password = 'fictional-pass-1'

let counter = 0
async function person(server: App = app) {
  const email = `hard${++counter}@example.test`
  const { token } = (await request(server).post('/v1/register').send({ email, password })).body
  const id: string = (await pool.query('SELECT id FROM users WHERE email = $1', [email])).rows[0].id
  return { id, auth: { Authorization: `Bearer ${token}` } }
}
type Person = Awaited<ReturnType<typeof person>>

const chat = (server: App, me: Person, text: string) =>
  request(server).post('/v1/chat').set(me.auth).send({ persona: 'companion', text })
const voice = (server: App, me: Person) =>
  request(server).post('/v1/voice').set(me.auth).field('persona', 'companion')
    .attach('audio', m4a(), { filename: 'voice.m4a', contentType: 'audio/mp4' })
const countMessages = async (me: Person): Promise<number> =>
  (await pool.query('SELECT count(*)::int AS n FROM messages WHERE owner_id = $1', [me.id])).rows[0].n

function assertError(response: Response, status: number, code: string) {
  assert.equal(response.status, status)
  assert.equal(response.body.error.code, code)
}

/** A synthetic 5-second M4A. */
function m4a(): Buffer {
  const box = (type: string, body: Buffer) => {
    const header = Buffer.alloc(8)
    header.writeUInt32BE(8 + body.length)
    header.write(type, 4, 'latin1')
    return Buffer.concat([header, body])
  }
  const mvhd = Buffer.alloc(100)
  mvhd.writeUInt32BE(1000, 12)
  mvhd.writeUInt32BE(5000, 16)
  return Buffer.concat([box('moov', box('mvhd', mvhd)), box('mdat', Buffer.alloc(1000))])
}

test('a cut-off voice upload gets one 400 and the server stays up', async t => {
  const log = t.mock.method(console, 'error', () => {})
  const me = await person()
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())

  const post = async (body: Buffer): Promise<string> => {
    const socket = net.connect((server.address() as AddressInfo).port, '127.0.0.1')
    socket.write(`POST /v1/voice HTTP/1.1\r\nHost: x\r\nAuthorization: ${me.auth.Authorization}\r\n`
      + `Content-Type: multipart/form-data; boundary=B\r\nContent-Length: ${body.length}\r\nConnection: close\r\n\r\n`)
    socket.write(body)
    let answer = ''
    for await (const chunk of socket) answer += chunk
    return answer
  }
  const field = '--B\r\nContent-Disposition: form-data; name="persona"\r\n\r\ncoach\r\n'
  const file = (type: string) =>
    `--B\r\nContent-Disposition: form-data; name="audio"; filename="v.m4a"\r\nContent-Type: ${type}\r\n\r\n`
  const bodies = [
    Buffer.concat([Buffer.from(field + file('audio/mp4')), m4a().subarray(0, 300)]),
    Buffer.concat([Buffer.from(field + file('audio/mp4')), m4a()]), // complete file, no closing boundary
    Buffer.concat([Buffer.from(field + file('audio/mpeg')), m4a()]),
    Buffer.from(field.slice(0, -4)),
    Buffer.from('garbage'),
  ]
  for (const body of bodies) {
    const answer = await post(body)
    assert.match(answer, /^HTTP\/1\.1 400 /)
    assert.equal(answer.split('HTTP/1.1').length, 2, 'answered once')
    assert.equal(JSON.parse(answer.split('\r\n\r\n')[1]!).error.code, 'INVALID_INPUT')
  }
  assert.equal(log.mock.callCount(), 0)
  assert.equal(await countMessages(me), 0)
  assert.equal((await voice(app, me)).status, 201)
})

test('a NUL character in chat, a note or a search is 400 and calls no provider', async () => {
  let calls = 0
  const server = createApp(pool, config, { ai: { name: 'spy', reply: async () => { calls++; return 'Hi' } } })
  const me = await person(server)
  assertError(await chat(server, me, 'a\u0000b'), 400, 'INVALID_INPUT')
  assertError(await request(server).post('/v1/memories').set(me.auth).send({ text: 'a\u0000b' }), 400, 'INVALID_INPUT')
  assertError(await request(server).get('/v1/memories?q=a%00b').set(me.auth), 400, 'INVALID_INPUT')
  assert.equal(calls, 0)
})

test('an account deleted while the reply is pending gets 401', async () => {
  let me: Person
  const ai: AiProvider = {
    name: 'slow',
    async reply() {
      assert.equal((await request(server).delete('/v1/me').set(me.auth).send({ password })).status, 204)
      return 'Too late'
    },
  }
  const server: App = createApp(pool, config, { ai })
  me = await person(server)
  assertError(await chat(server, me, 'Hi'), 401, 'UNAUTHORIZED')
  assert.equal(await countMessages(me), 0)
})

test('one deadline covers all provider work, and the provider is told to stop', async t => {
  t.mock.method(console, 'error', () => {})
  const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
  const signals: AbortSignal[] = []
  // Each step fits in the deadline, but together they do not.
  const speech: SpeechProvider = {
    name: 'slow',
    async transcribe(_audio, signal) { signals.push(signal); await wait(600); return 'Hi' },
    async synthesize(_text, signal) { signals.push(signal); await wait(600); return Buffer.from('mp3') },
  }
  const server = createApp(pool, config, { speech, providerTimeoutMs: 1000 })
  const me = await person(server)
  assertError(await voice(server, me), 503, 'PROVIDER_DOWN')
  assert.equal(signals.length, 2)
  assert.ok(signals.every(signal => signal.aborted))
  await wait(400)
  assert.equal(await countMessages(me), 0, 'nothing is saved after the failure')
})

test('mock-down shows an outage in chat and voice', async t => {
  t.mock.method(console, 'error', () => {})
  const aiDown = createApp(pool, config, { ai: mockDownAiProvider })
  const speechDown = createApp(pool, config, { speech: mockDownSpeechProvider })
  const me = await person()
  assertError(await chat(aiDown, me, 'Hi'), 503, 'PROVIDER_DOWN')
  assertError(await voice(aiDown, me), 503, 'PROVIDER_DOWN')
  assertError(await voice(speechDown, me), 503, 'PROVIDER_DOWN')
  assert.equal((await chat(speechDown, me, 'Hi')).status, 201, 'text chat does not need speech')
  assert.equal(await countMessages(me), 2)
})

test('self-harm wording is recognised in English, Hinglish and Hindi', () => {
  const crisis = [
    'I want to die', "I don't want to live anymore", 'I don’t want to live', 'thinking about SUICIDE', 'I will kill myself.',
    'I keep cutting myself', 'going to end my life', 'self-harm',
    'Main marna chahta hoon', 'mar jaana chahti hu', 'ab jeena nahi chahta', 'jeene ka mann nahi hai', 'khudkushi', 'khud kushi',
    'aatmahatya karne ka soch raha', 'apni jaan de dungi', 'khud ko khatam kar lu', 'apni zindagi khatam karni hai',
    'मैं मरना चाहता हूँ', 'आत्महत्या', 'ख़ुदकुशी', 'अब जीना नहीं चाहती', 'अपनी ज़िन्दगी खत्म',
    'I want to kill my self', 'i dont wanna live anymore', 'I don’t wanna be alive', 'I want to end it all', 'I want to be dead',
    'mujhe marna hai', 'mujhe ab mar jana hai', 'marne ka man kar raha hai', 'mar jaun kya', 'ab jeena nahi hai',
    'jeene ki ichha nahi hai', 'zindagi khatam karna chahta hu', 'apni life khatam kar lunga', 'apni life end karna chahti hu',
    'मुझे मरना है', 'मरने का मन कर रहा है', 'अब जीना नहीं है', 'जीने की इच्छा नहीं है', 'ज़िंदगी ख़त्म करना चाहता हूँ',
  ]
  for (const text of crisis) assert.ok(isCrisis(text), text)
  const ordinary = [
    'Aaj ka din thoda busy tha', 'My phone battery is dead', 'Hasi se mar jaunga', 'I cut my finger while cooking',
    'This deadline is killing me', 'Resume kaise sudharun?', 'Khushi hui sunkar', 'Khud ko improve karna hai', 'मुझे खुशी हुई',
    'I want to live in Mumbai', 'Keys in the top drawer', 'I want to end it on time', 'Machhar marna hai', 'Kaam khatam karna hai',
    'Marne ka mann nahi hai', 'Jeene ka tarika sikhna hai', 'Life mein kuch karna hai', 'Zindagi achhi hai', 'मरने का मन नहीं है',
  ]
  for (const text of ordinary) assert.ok(!isCrisis(text), text)
})

test('a self-harm message gets the helpline, not the model, even with the limit used or AI down', async t => {
  t.mock.method(console, 'error', () => {})
  let calls = 0
  const ai: AiProvider = { name: 'spy', reply: async () => { calls++; return 'OK' } }
  const server = createApp(pool, config, { ai, limits: { chatCalls: 1, voiceSeconds: 300 } })
  const me = await person(server)
  assert.equal((await chat(server, me, 'Hi')).status, 201)
  assertError(await chat(server, me, 'Hi again'), 429, 'LIMIT')

  const response = await chat(server, me, 'Main marna chahta hoon')
  assert.equal(response.status, 201)
  assert.deepEqual(Object.keys(response.body).sort(), ['assistant', 'user'])
  assert.equal(response.body.assistant.text, CRISIS_REPLY)
  assert.match(CRISIS_REPLY, /14416/)
  assert.equal(calls, 1)
  assert.equal(await countMessages(me), 4, 'the turn is saved like any other')
  assert.equal((await chat(createApp(pool, config, { ai: mockDownAiProvider }), me, 'I want to die')).status, 201)

  const gone = '00000000-0000-4000-8000-000000000000'
  for (const path of ['/v1/chat', '/v1/chat/stream']) {
    const send = (text: string) =>
      request(server).post(path).set(me.auth).send({ persona: 'companion', text, memoryId: gone, goalId: gone })
    const answer = await send('mujhe marna hai')
    assert.ok(answer.status < 300, `${path} answers although the attachment is gone`)
    assertError(await send('Hi'), 404, 'NOT_FOUND')
  }
  assert.equal(calls, 1)
})

test('a spoken self-harm message gets the helpline, with text only when speech fails', async t => {
  t.mock.method(console, 'error', () => {})
  const spoken: string[] = []
  const ai = mockDownAiProvider
  const transcribe = async () => 'I want to die'
  const working: SpeechProvider = {
    name: 'ok', transcribe, synthesize: async text => { spoken.push(text); return Buffer.from('mp3') },
  }
  const mute: SpeechProvider = { name: 'mute', transcribe, synthesize: async () => { throw new Error('down') } }
  const me = await person()
  const heard = await voice(createApp(pool, config, { ai, speech: working }), me)
  assert.equal(heard.status, 201)
  assert.equal(heard.body.assistant.text, CRISIS_REPLY)
  assert.deepEqual(spoken, [CRISIS_REPLY])
  assert.equal(heard.body.audioBase64, Buffer.from('mp3').toString('base64'))
  const textOnly = await voice(createApp(pool, config, { ai, speech: mute }), me)
  assert.equal(textOnly.status, 201)
  assert.equal(textOnly.body.assistant.text, CRISIS_REPLY)
  assert.equal(textOnly.body.audioBase64, '')
})
