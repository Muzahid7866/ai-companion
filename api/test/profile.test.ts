import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import request, { type Response } from 'supertest'
import { createApp } from '../src/app.ts'
import { openTestDatabase } from './database.ts'

const pool = await openTestDatabase()
after(() => pool.end())

const config = { SESSION_TTL_HOURS: 24, LOGIN_MAX_ATTEMPTS: 5, LOGIN_WINDOW_MINUTES: 15 }
let app = createApp(pool, config)

const password = 'fictional-pass-1'
const details = { name: 'Asha Demo', phone: '+91 (98765) 432-10', city: 'Jaipur', language: 'Hinglish' }
let counter = 0

async function person() {
  const email = `profile${++counter}@example.test`
  const { token } = (await request(app).post('/v1/register').send({ email, password })).body as { token: string }
  return { email, token }
}
const auth = (token: string) => ({ Authorization: `Bearer ${token}` })
const show = (token: string) => request(app).get('/v1/me').set(auth(token))
const save = (token: string, body: object) => request(app).put('/v1/me').set(auth(token)).send(body)

function assertError(response: Response, status: number, code: string) {
  assert.equal(response.status, status)
  assert.equal(response.body.error.code, code)
}

test('a new account has a blank profile, and saved details survive a restart and a new login', async () => {
  const me = await person()
  const blank = await show(me.token)
  assert.equal(blank.status, 200)
  assert.equal(blank.get('Cache-Control'), 'no-store')
  assert.deepEqual(Object.keys(blank.body).sort(), ['city', 'createdAt', 'email', 'id', 'language', 'name', 'phone', 'role'])
  const { id, createdAt, ...rest } = blank.body
  assert.deepEqual(rest, { email: me.email, name: '', phone: '', city: '', language: 'English', role: 'customer' })
  assert.match(id, /^[\da-f-]{36}$/)
  assert.equal(new Date(createdAt).toISOString(), createdAt)

  const saved = await save(me.token, { ...details, name: '  Asha Demo ', city: ' Jaipur ' })
  assert.equal(saved.status, 200)
  assert.deepEqual(saved.body, { ...blank.body, ...details })

  app = createApp(pool, config) // a fresh app stands in for a server restart
  const { token } = (await request(app).post('/v1/login').send({ email: me.email, password })).body
  assert.deepEqual((await show(token)).body, saved.body)
})

test('empty strings clear the optional fields', async () => {
  const me = await person()
  await save(me.token, details)
  const cleared = await save(me.token, { name: '', phone: ' ', city: '', language: 'Hindi' })
  assert.equal(cleared.status, 200)
  const { name, phone, city, language } = cleared.body
  assert.deepEqual({ name, phone, city, language }, { name: '', phone: '', city: '', language: 'Hindi' })
})

test('length and phone limits are checked at the edge', async () => {
  const me = await person()
  for (const good of [{ name: '🌱'.repeat(80) }, { city: 'x'.repeat(80) }, { phone: '1234567' }, { phone: '+123456789012345' }])
    assert.equal((await save(me.token, { ...details, ...good })).status, 200, JSON.stringify(good))
  const kept = (await show(me.token)).body
  for (const bad of [
    { name: '🌱'.repeat(81) }, { city: 'x'.repeat(81) }, { name: 'a\nb' }, { city: 'a\0b' }, { name: null }, { name: 5 },
    { phone: '123456' }, { phone: '1234567890123456' }, { phone: 'call me' }, { phone: '12+34567' }, { phone: '( ) ( ) -' },
    { language: 'French' }, { language: 'english' }, { language: '' },
  ]) assertError(await save(me.token, { ...details, ...bad }), 400, 'INVALID_INPUT')
  assert.deepEqual((await show(me.token)).body, kept, 'a refused change saves nothing')
})

test('only the four details can be sent, and all of them are needed', async () => {
  const me = await person()
  const before = (await show(me.token)).body
  for (const extra of [{ role: 'admin' }, { email: 'other@example.test' }, { id: before.id }, { ownerId: before.id }, { createdAt: before.createdAt }])
    assertError(await save(me.token, { ...details, ...extra }), 400, 'INVALID_INPUT')
  for (const key of Object.keys(details))
    assertError(await save(me.token, Object.fromEntries(Object.entries(details).filter(([name]) => name !== key))), 400, 'INVALID_INPUT')
  assertError(await save(me.token, []), 400, 'INVALID_INPUT')
  assert.deepEqual((await show(me.token)).body, before)
  assertError(await request(app).post('/v1/register')
    .send({ email: 'boss@example.test', password, role: 'admin' }), 400, 'INVALID_INPUT')
})

test('each account sees and changes only its own profile', async () => {
  const [me, other] = [await person(), await person()]
  await save(me.token, details)
  const theirs = (await show(other.token)).body
  assert.equal(theirs.email, other.email)
  assert.equal(theirs.name, '')
  await save(other.token, { ...details, name: 'Ravi Demo' })
  assert.equal((await show(me.token)).body.name, 'Asha Demo')
})

test('profile routes need a valid session, also after sign-out and deletion', async () => {
  const bad = 'x'.repeat(43)
  assertError(await request(app).get('/v1/me'), 401, 'UNAUTHORIZED')
  assertError(await show(bad), 401, 'UNAUTHORIZED')
  assertError(await save(bad, details), 401, 'UNAUTHORIZED')

  const me = await person()
  await save(me.token, details)
  assertError(await request(app).delete('/v1/me').set(auth(me.token)).send({ password: 'wrong-password-1' }), 403, 'WRONG_PASSWORD')
  assert.equal((await show(me.token)).status, 200)
  assert.equal((await request(app).delete('/v1/me').set(auth(me.token)).send({ password })).status, 204)
  assertError(await show(me.token), 401, 'UNAUTHORIZED')
  const { rowCount } = await pool.query('SELECT 1 FROM users WHERE email = $1', [me.email])
  assert.equal(rowCount, 0, 'the details go with the account')
})

test('there is no admin directory in this version', async () => {
  const me = await person()
  for (const path of ['/v1/admin/customers', '/v1/admin/customers?q=a'])
    assertError(await request(app).get(path).set(auth(me.token)), 404, 'NOT_FOUND')
})

test('a database failure is a safe 500 and logs no details', async t => {
  const me = await person()
  const log = t.mock.method(console, 'error', () => {})
  const query = pool.query.bind(pool)
  t.mock.method(pool, 'query', (...args: unknown[]) => String(args[0]).startsWith('UPDATE users')
    ? Promise.reject(new Error('Asha Demo Jaipur')) : (query as (...values: unknown[]) => unknown)(...args))
  assertError(await save(me.token, details), 500, 'INTERNAL')
  assert.doesNotMatch(JSON.stringify(log.mock.calls.map(call => call.arguments.map(String))), /Asha|Jaipur|98765/)
})
