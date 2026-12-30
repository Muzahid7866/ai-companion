import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, test } from 'node:test'
import request, { type Response } from 'supertest'
import { createApp } from '../src/app.ts'
import { openTestDatabase } from './database.ts'

const pool = await openTestDatabase()
after(() => pool.end())

const config = { SESSION_TTL_HOURS: 24, LOGIN_MAX_ATTEMPTS: 5, LOGIN_WINDOW_MINUTES: 15 }
let app = createApp(pool, config)

let counter = 0
type Person = { token: string; id: string }

async function person(): Promise<Person> {
  const email = `notes${++counter}@example.test`
  const { token } = (await request(app).post('/v1/register').send({ email, password: 'fictional-pass-1' })).body
  const id = (await pool.query('SELECT id FROM users WHERE email = $1', [email])).rows[0].id
  return { token, id }
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` })
const save = (token: string, body: object) => request(app).post('/v1/memories').set(auth(token)).send(body)
const list = (token: string, query = '') => request(app).get(`/v1/memories${query}`).set(auth(token))
const remove = (token: string, id: string) =>
  request(app).delete(`/v1/memories/${encodeURIComponent(id)}`).set(auth(token))
const texts = (response: Response) => response.body.items.map((note: { text: string }) => note.text)

function assertError(response: Response, status: number, code: string) {
  assert.equal(response.status, status)
  assert.deepEqual(Object.keys(response.body), ['error'])
  assert.deepEqual(Object.keys(response.body.error).sort(), ['code', 'message'])
  assert.equal(response.body.error.code, code)
}

test('save, restart, search, delete and search again', async () => {
  const me = await person()
  const saved = await save(me.token, { text: '  Keys in the top drawer  ' })
  assert.equal(saved.status, 201)
  assert.deepEqual(Object.keys(saved.body).sort(), ['category', 'createdAt', 'id', 'pinned', 'text'])
  assert.equal(saved.body.text, 'Keys in the top drawer')
  assert.equal(new Date(saved.body.createdAt).toISOString(), saved.body.createdAt)

  app = createApp(pool, config) // a fresh app stands in for a server restart
  const found = await list(me.token, '?q=KEYS')
  assert.equal(found.status, 200)
  assert.equal(found.get('Cache-Control'), 'no-store')
  assert.deepEqual(found.body, { items: [saved.body] })

  const deleted = await remove(me.token, saved.body.id)
  assert.equal(deleted.status, 204)
  assert.equal(deleted.text, '')
  assert.deepEqual((await list(me.token, '?q=keys')).body, { items: [] })
  assertError(await remove(me.token, saved.body.id), 404, 'NOT_FOUND')
})

test('notes list newest first and search matches a literal substring', async () => {
  const me = await person()
  for (const text of ['Gym at 7', '100% sure', 'Passport in the blue_box', 'Mummy ka birthday 12 March'])
    assert.equal((await save(me.token, { text })).status, 201)
  assert.deepEqual(texts(await list(me.token)),
    ['Mummy ka birthday 12 March', 'Passport in the blue_box', '100% sure', 'Gym at 7'])
  assert.deepEqual(texts(await list(me.token, '?q=%25')), ['100% sure'])
  assert.deepEqual(texts(await list(me.token, '?q=_')), ['Passport in the blue_box'])
  assert.deepEqual(texts(await list(me.token, '?q=birthday%2012')), ['Mummy ka birthday 12 March'])
  assert.deepEqual(texts(await list(me.token, '?q=nothing')), [])
  assert.equal((await list(me.token, '?q=')).body.items.length, 4, 'an empty search lists everything')
})

test('another user cannot see, search or delete my notes', async () => {
  const [me, other] = [await person(), await person()]
  const { id } = (await save(me.token, { text: 'Locker code is with Didi' })).body
  assert.deepEqual((await list(other.token)).body, { items: [] })
  assert.deepEqual((await list(other.token, '?q=Locker')).body, { items: [] })
  assertError(await remove(other.token, id), 404, 'NOT_FOUND')
  assert.equal((await list(me.token)).body.items.length, 1)
})

test('a deleted note can no longer go with a chat message, and chat copies stay', async () => {
  const me = await person()
  const { id } = (await save(me.token, { text: 'Keys in the top drawer' })).body
  const chat = (memoryId: string) =>
    request(app).post('/v1/chat').set(auth(me.token)).send({ persona: 'companion', text: 'Keys kahan hain?', memoryId })
  assert.equal((await chat(id)).status, 201)
  assert.equal((await remove(me.token, id)).status, 204)
  assertError(await chat(id), 404, 'NOT_FOUND')
  const history = await request(app).get('/v1/messages?persona=companion').set(auth(me.token))
  assert.equal(history.body.items.length, 2, 'deleting the note does not touch the chat')
})

test('note input is validated', async () => {
  const me = await person()
  for (const body of [{}, { text: '' }, { text: '   ' }, { text: 7 }, { text: 'a'.repeat(501) },
    { text: 'Hi', ownerId: me.id }, { text: ['Hi'] }, []])
    assertError(await save(me.token, body), 400, 'INVALID_INPUT')
  assert.equal((await save(me.token, { text: 'a'.repeat(500) })).status, 201)
  assert.equal((await save(me.token, { text: '😀'.repeat(500) })).status, 201)

  for (const query of ['?q=a&q=b', '?search=a', `?q=${'a'.repeat(501)}`])
    assertError(await list(me.token, query), 400, 'INVALID_INPUT')
  for (const id of ['not-a-uuid', randomUUID()]) assertError(await remove(me.token, id), 404, 'NOT_FOUND')
  const { id } = (await save(me.token, { text: 'Body test' })).body
  assertError(await remove(me.token, id).send({ id }), 400, 'INVALID_INPUT')
})

test('note routes need a valid session', async () => {
  assertError(await request(app).post('/v1/memories').send({ text: 'Hi' }), 401, 'UNAUTHORIZED')
  assertError(await request(app).get('/v1/memories'), 401, 'UNAUTHORIZED')
  assertError(await request(app).delete(`/v1/memories/${randomUUID()}`), 401, 'UNAUTHORIZED')
})
