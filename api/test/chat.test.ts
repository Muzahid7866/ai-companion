import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, test } from 'node:test'
import request, { type Response } from 'supertest'
import { createApp } from '../src/app.ts'
import type { AiProvider, ReplyRequest } from '../src/providers/ai/port.ts'
import { openTestDatabase } from './database.ts'

const pool = await openTestDatabase()
after(() => pool.end())

const config = { SESSION_TTL_HOURS: 24, LOGIN_MAX_ATTEMPTS: 5, LOGIN_WINDOW_MINUTES: 15 }
const app = createApp(pool, config)

let counter = 0
type Person = { token: string; id: string }

async function person(server = app): Promise<Person> {
  const email = `chat${++counter}@example.test`
  const { token } = (await request(server).post('/v1/register').send({ email, password: 'fictional-pass-1' })).body
  const id = (await pool.query('SELECT id FROM users WHERE email = $1', [email])).rows[0].id
  return { token, id }
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` })
const chat = (token: string, body: object, server = app) =>
  request(server).post('/v1/chat').set(auth(token)).send(body)
const history = (token: string, query = '?persona=companion') =>
  request(app).get(`/v1/messages${query}`).set(auth(token))
const clear = (token: string, query = '?persona=companion') =>
  request(app).delete(`/v1/messages${query}`).set(auth(token))
const addNote = async (ownerId: string, text: string): Promise<string> =>
  (await pool.query('INSERT INTO memories (owner_id, body) VALUES ($1, $2) RETURNING id', [ownerId, text])).rows[0].id
const countMessages = async (ownerId: string): Promise<number> =>
  (await pool.query('SELECT count(*)::int AS n FROM messages WHERE owner_id = $1', [ownerId])).rows[0].n

function assertError(response: Response, status: number, code: string) {
  assert.equal(response.status, status)
  assert.deepEqual(Object.keys(response.body), ['error'])
  assert.deepEqual(Object.keys(response.body.error).sort(), ['code', 'message'])
  assert.equal(response.body.error.code, code)
}

function assertMessage(message: Record<string, unknown>, role: string, text: string) {
  assert.deepEqual(Object.keys(message).sort(), ['createdAt', 'feedback', 'id', 'role', 'starred', 'text'])
  assert.match(String(message.id), /^[0-9a-f-]{36}$/)
  assert.equal(message.role, role)
  assert.equal(message.text, text)
  assert.equal(new Date(String(message.createdAt)).toISOString(), message.createdAt)
}

/** Records what the model was given and answers with a fixed reply. */
function spyProvider(reply: () => Promise<string>) {
  const calls: ReplyRequest[] = []
  const provider: AiProvider = { name: 'spy', reply: request => { calls.push(request); return reply() } }
  return { provider, calls }
}

test('a Hinglish message returns a turn and is saved with the reply', async () => {
  const me = await person()
  const response = await chat(me.token, { persona: 'companion', text: '  Aaj mera din bahut accha tha!  ' })
  assert.equal(response.status, 201)
  assert.deepEqual(Object.keys(response.body).sort(), ['assistant', 'user'])
  assertMessage(response.body.user, 'user', 'Aaj mera din bahut accha tha!')
  assertMessage(response.body.assistant, 'assistant', '[Demo] Aaj ka din kaisa raha?')

  const reopened = await history(me.token)
  assert.equal(reopened.status, 200)
  assert.equal(reopened.get('Cache-Control'), 'no-store')
  assert.deepEqual(reopened.body, { items: [response.body.user, response.body.assistant], hasMore: false })
})

test('each persona keeps its own transcript', async () => {
  const me = await person()
  await chat(me.token, { persona: 'companion', text: 'Hi friend' })
  const coach = await chat(me.token, { persona: 'coach', text: 'Interview prep' })
  assert.equal(coach.body.assistant.text, '[Demo] Aaj ka goal kya hai?')
  const items = (await history(me.token, '?persona=coach')).body.items
  assert.deepEqual(items.map((m: { text: string }) => m.text), ['Interview prep', '[Demo] Aaj ka goal kya hai?'])
})

test('another user sees, uses and deletes nothing of mine', async () => {
  const [me, other] = [await person(), await person()]
  await chat(me.token, { persona: 'companion', text: 'Private line' })
  const note = await addNote(me.id, 'Keys in the top drawer')

  assert.deepEqual((await history(other.token)).body, { items: [], hasMore: false })
  assertError(await chat(other.token, { persona: 'companion', text: 'Hi', memoryId: note }), 404, 'NOT_FOUND')
  assert.equal(await countMessages(other.id), 0, 'nothing is saved when the note is refused')
  assert.equal((await clear(other.token)).status, 204)
  assert.equal(await countMessages(me.id), 2)
})

test('an unknown note returns 404 and calls no provider', async () => {
  const spy = spyProvider(async () => 'unused')
  const server = createApp(pool, config, { ai: spy.provider })
  const me = await person(server)
  assertError(await chat(me.token, { persona: 'coach', text: 'Hi', memoryId: randomUUID() }, server), 404, 'NOT_FOUND')
  assert.equal(spy.calls.length, 0)
})

test('the model gets only this persona\'s last 10 messages and the selected note', async () => {
  const spy = spyProvider(async () => 'Reply')
  const server = createApp(pool, config, { ai: spy.provider })
  const me = await person(server)
  for (let i = 1; i <= 6; i++) await chat(me.token, { persona: 'coach', text: `Coach ${i}` }, server)
  await chat(me.token, { persona: 'companion', text: 'Other persona' }, server)
  const note = await addNote(me.id, 'Keys in the top drawer')
  await addNote(me.id, 'Not selected')

  spy.calls.length = 0
  assert.equal((await chat(me.token, { persona: 'coach', text: 'Kahan hain?', memoryId: note }, server)).status, 201)
  const [call] = spy.calls
  assert.ok(call)
  assert.equal(call.persona, 'coach')
  assert.equal(call.text, 'Kahan hain?')
  assert.equal(call.note, 'Keys in the top drawer')
  assert.equal(call.history.length, 10)
  assert.deepEqual(call.history.slice(0, 2), [{ role: 'user', text: 'Coach 2' }, { role: 'assistant', text: 'Reply' }])
  assert.deepEqual(call.history.at(-2), { role: 'user', text: 'Coach 6' })
  assert.ok(!JSON.stringify(call).includes('Other persona') && !JSON.stringify(call).includes('Not selected'))

  await chat(me.token, { persona: 'coach', text: 'No note' }, server)
  assert.ok(!('note' in spy.calls[1]!), 'a note goes with one message only')
})

test('history returns the latest 50 oldest first', async () => {
  const me = await person()
  await pool.query(
    `INSERT INTO messages (owner_id, persona, role, body)
     SELECT $1, 'companion', CASE WHEN n % 2 = 1 THEN 'user' ELSE 'assistant' END, 'Line ' || n
     FROM generate_series(1, 55) AS n`, [me.id])
  const items = (await history(me.token)).body.items
  assert.equal(items.length, 50)
  assert.equal(items[0].text, 'Line 6')
  assert.equal(items[49].text, 'Line 55')
})

test('clearing a chat removes only that persona', async () => {
  const me = await person()
  await chat(me.token, { persona: 'companion', text: 'One' })
  await chat(me.token, { persona: 'coach', text: 'Two' })
  await addNote(me.id, 'Kept note')
  const response = await clear(me.token)
  assert.equal(response.status, 204)
  assert.equal(response.text, '')
  assert.deepEqual((await history(me.token)).body, { items: [], hasMore: false })
  assert.equal((await history(me.token, '?persona=coach')).body.items.length, 2)
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM memories WHERE owner_id = $1', [me.id])).rows[0].n, 1)
})

test('chat input is validated', async () => {
  const me = await person()
  const bodies = [
    {},
    { persona: 'companion' },
    { text: 'Hi' },
    { persona: 'friend', text: 'Hi' },
    { persona: 'companion', text: '   ' },
    { persona: 'companion', text: 5 },
    { persona: 'companion', text: 'a'.repeat(2001) },
    { persona: 'companion', text: 'Hi', memoryId: 'note-1' },
    { persona: 'companion', text: 'Hi', ownerId: me.id },
    [],
  ]
  for (const body of bodies) assertError(await chat(me.token, body), 400, 'INVALID_INPUT')
  assertError(await request(app).post('/v1/chat').set(auth(me.token)).type('json').send('{"persona":'), 400, 'INVALID_INPUT')
  assert.equal(await countMessages(me.id), 0)
  assert.equal((await chat(me.token, { persona: 'companion', text: 'a'.repeat(2000) })).status, 201)
  assert.equal((await chat(me.token, { persona: 'companion', text: '😀'.repeat(2000) })).status, 201)
})

test('the persona query is validated', async () => {
  const me = await person()
  for (const query of ['', '?persona=friend', '?persona=coach&persona=companion', '?persona=coach&ownerId=x', '?Persona=coach']) {
    assertError(await history(me.token, query), 400, 'INVALID_INPUT')
    assertError(await clear(me.token, query), 400, 'INVALID_INPUT')
  }
  assertError(await clear(me.token).send({ persona: 'companion' }), 400, 'INVALID_INPUT')
})

test('chat routes need a valid session', async () => {
  assertError(await request(app).post('/v1/chat').send({ persona: 'coach', text: 'Hi' }), 401, 'UNAUTHORIZED')
  assertError(await request(app).get('/v1/messages?persona=coach'), 401, 'UNAUTHORIZED')
  assertError(await request(app).delete('/v1/messages?persona=coach'), 401, 'UNAUTHORIZED')
  const me = await person()
  await request(app).delete('/v1/session').set(auth(me.token))
  assertError(await history(me.token), 401, 'UNAUTHORIZED')
})

test('a provider outage returns 503, saves nothing and logs no chat text', async t => {
  const log = t.mock.method(console, 'error', () => {})
  const failures: Array<() => Promise<string>> = [
    async () => { throw new Error('upstream said: Secret words') },
    async () => '   ',
    () => new Promise(() => {}),
  ]
  for (const reply of failures) {
    const server = createApp(pool, config, { ai: spyProvider(reply).provider, providerTimeoutMs: 50 })
    const me = await person(server)
    const response = await chat(me.token, { persona: 'companion', text: 'Secret words' }, server)
    assertError(response, 503, 'PROVIDER_DOWN')
    assert.doesNotMatch(response.text, /Secret/)
    assert.equal(await countMessages(me.id), 0)
  }
  assert.equal(log.mock.callCount(), 3)
  assert.ok(!log.mock.calls.flatMap(call => call.arguments).join('\n').includes('Secret'))
})

test('a failed save keeps neither message', async t => {
  t.mock.method(console, 'error', () => {})
  // PostgreSQL rejects a NUL character, so the assistant insert fails after the user insert.
  const server = createApp(pool, config, { ai: spyProvider(async () => 'bad \u0000 reply').provider })
  const me = await person(server)
  assertError(await chat(me.token, { persona: 'coach', text: 'Hi' }, server), 500, 'INTERNAL')
  assert.equal(await countMessages(me.id), 0)
})

test('deleting the account removes its messages', async () => {
  const me = await person()
  await chat(me.token, { persona: 'coach', text: 'Hi' })
  const response = await request(app).delete('/v1/me').set(auth(me.token)).send({ password: 'fictional-pass-1' })
  assert.equal(response.status, 204)
  assert.equal(await countMessages(me.id), 0)
})
