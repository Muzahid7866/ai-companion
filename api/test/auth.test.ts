import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { after, test } from 'node:test'
import request, { type Response } from 'supertest'
import { createApp } from '../src/app.ts'
import { openTestDatabase } from './database.ts'

const PASSWORD = 'fictional-pass-1'
const WRONG = 'fictional-wrong-1'

const pool = await openTestDatabase()
after(() => pool.end())

const config = { SESSION_TTL_HOURS: 24, LOGIN_MAX_ATTEMPTS: 5, LOGIN_WINDOW_MINUTES: 15 }
const app = createApp(pool, config)

let counter = 0
const newEmail = () => `user${++counter}@example.test`
const register = (email: string, password = PASSWORD) =>
  request(app).post('/v1/register').send({ email, password })
const login = (email: string, password = PASSWORD) =>
  request(app).post('/v1/login').send({ email, password })
const logout = (token: string) =>
  request(app).delete('/v1/session').set('Authorization', `Bearer ${token}`)
const deleteMe = (token: string, body: object) =>
  request(app).delete('/v1/me').set('Authorization', `Bearer ${token}`).send(body)
const digest = (token: string) => createHash('sha256').update(token).digest()

function assertError(response: Response, status: number, code: string) {
  assert.equal(response.status, status)
  assert.deepEqual(Object.keys(response.body), ['error'])
  assert.deepEqual(Object.keys(response.body.error).sort(), ['code', 'message'])
  assert.equal(response.body.error.code, code)
}

function assertSession(response: Response, status: number) {
  assert.equal(response.status, status)
  assert.deepEqual(Object.keys(response.body).sort(), ['expiresAt', 'token'])
  assert.equal(Buffer.from(response.body.token, 'base64url').length, 32)
  const hours = (Date.parse(response.body.expiresAt) - Date.now()) / 3_600_000
  assert.ok(Math.abs(hours - 24) < 0.05, `expires in ${hours} hours`)
}

test('register returns a session and stores only hashes', async () => {
  const email = newEmail()
  const response = await register(email)
  assertSession(response, 201)
  const { rows } = await pool.query(
    'SELECT password_hash, token_digest FROM users JOIN sessions ON owner_id = users.id WHERE email = $1', [email])
  assert.equal(rows.length, 1)
  assert.match(rows[0].password_hash, /^\$argon2id\$/)
  assert.deepEqual(rows[0].token_digest, digest(response.body.token))
})

test('register normalizes the email and rejects a duplicate', async () => {
  const email = newEmail()
  assert.equal((await register(`  ${email.toUpperCase()} `)).status, 201)
  assertError(await register(email), 409, 'EMAIL_TAKEN')
  assert.equal((await login(` ${email.toUpperCase()}`)).status, 200)
})

test('simultaneous registrations create one account', async () => {
  const email = newEmail()
  const statuses = (await Promise.all([register(email), register(email)])).map(r => r.status)
  assert.deepEqual(statuses.sort(), [201, 409])
})

test('password must be 12 to 128 characters without outer spaces', async () => {
  for (const password of ['a'.repeat(11), 'a'.repeat(129), ' '.repeat(12), ` ${PASSWORD}`, '😀'.repeat(6)])
    assertError(await register(newEmail(), password), 400, 'INVALID_INPUT')
  for (const password of ['a'.repeat(12), 'a'.repeat(128), '😀'.repeat(12)])
    assert.equal((await register(newEmail(), password)).status, 201)
})

test('invalid bodies are rejected', async () => {
  const email = newEmail()
  const bodies = [
    { email, password: PASSWORD, ownerId: '00000000-0000-4000-8000-000000000001' },
    { email },
    { email: 'not-an-email', password: PASSWORD },
    { email: [email], password: PASSWORD },
    [],
  ]
  for (const route of ['/v1/register', '/v1/login'])
    for (const body of bodies)
      assertError(await request(app).post(route).send(body), 400, 'INVALID_INPUT')
  assertError(await request(app).post('/v1/login'), 400, 'INVALID_INPUT')
  assertError(await request(app).post('/v1/login').type('json').send('{"email":'), 400, 'INVALID_INPUT')
  assertError(await request(app).post('/v1/login').type('text').send('hello'), 400, 'INVALID_INPUT')
})

test('a body over 16 KB returns 413', async () => {
  assertError(await register(newEmail(), 'a'.repeat(17_000)), 413, 'TOO_LARGE')
})

test('login returns a separate session', async () => {
  const email = newEmail()
  const first = (await register(email)).body.token
  const response = await login(email)
  assertSession(response, 200)
  assert.equal(response.get('Cache-Control'), 'no-store')
  assert.notEqual(response.body.token, first)
  assert.equal((await logout(response.body.token)).status, 204)
  assert.equal((await logout(first)).status, 204, 'signing out one session keeps the other')
})

test('a wrong password and an unknown email look the same', async () => {
  const email = newEmail()
  await register(email)
  const wrong = await login(email, WRONG)
  const unknown = await login(newEmail())
  assertError(wrong, 401, 'UNAUTHORIZED')
  assertError(unknown, 401, 'UNAUTHORIZED')
  assert.deepEqual(wrong.body, unknown.body)
})

test('the sixth wrong login is limited for that email only', async () => {
  const [email, other] = [newEmail(), newEmail()]
  await register(email)
  await register(other)
  for (let i = 0; i < 5; i++) assertError(await login(email, WRONG), 401, 'UNAUTHORIZED')
  assertError(await login(email, WRONG), 429, 'LIMIT')
  assertError(await login(email.toUpperCase()), 429, 'LIMIT')
  assert.equal((await login(other)).status, 200)
})

test('parallel wrong logins cannot bypass the limit', async () => {
  const email = newEmail()
  const statuses = (await Promise.all(Array.from({ length: 8 }, () => login(email, WRONG)))).map(r => r.status)
  assert.deepEqual(statuses.sort(), [401, 401, 401, 401, 401, 429, 429, 429])
})

test('a successful login clears earlier failures', async () => {
  const email = newEmail()
  await register(email)
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < 4; i++) assert.equal((await login(email, WRONG)).status, 401)
    assert.equal((await login(email)).status, 200)
  }
})

test('a signed-out token stops working', async () => {
  const { token } = (await register(newEmail())).body
  const response = await logout(token)
  assert.equal(response.status, 204)
  assert.equal(response.text, '')
  assertError(await logout(token), 401, 'UNAUTHORIZED')
})

test('sign out takes no body', async () => {
  const { token } = (await register(newEmail())).body
  assertError(await logout(token).send({ ownerId: 'x' }), 400, 'INVALID_INPUT')
  assert.equal((await logout(token)).status, 204)
})

test('missing and malformed tokens are rejected', async () => {
  assertError(await request(app).delete('/v1/session'), 401, 'UNAUTHORIZED')
  assertError(await request(app).delete('/v1/me').send({ password: PASSWORD }), 401, 'UNAUTHORIZED')
  for (const token of ['demo', 'A'.repeat(43)]) assertError(await logout(token), 401, 'UNAUTHORIZED')
})

test('an expired session is rejected', async () => {
  const email = newEmail()
  const { token } = (await register(email)).body
  await pool.query(`UPDATE sessions SET expires_at = now() - interval '1 second' WHERE token_digest = $1`, [digest(token)])
  assertError(await logout(token), 401, 'UNAUTHORIZED')
  assertError(await deleteMe(token, { password: PASSWORD }), 401, 'UNAUTHORIZED')
  assert.equal((await login(email)).status, 200)
})

test('deleting an account needs the password and removes only that user', async () => {
  const counts = async (id: string) => (await pool.query(
    `SELECT (SELECT count(*)::int FROM users WHERE id = $1) AS users,
            (SELECT count(*)::int FROM sessions WHERE owner_id = $1) AS sessions,
            (SELECT count(*)::int FROM messages WHERE owner_id = $1) AS messages,
            (SELECT count(*)::int FROM memories WHERE owner_id = $1) AS memories`, [id])).rows[0]

  const people = []
  for (let i = 0; i < 2; i++) {
    const email = newEmail()
    const { token } = (await register(email)).body
    const id = (await pool.query('SELECT id FROM users WHERE email = $1', [email])).rows[0].id
    await pool.query(`INSERT INTO messages (owner_id, persona, role, body) VALUES ($1, 'coach', 'user', 'Hi')`, [id])
    await pool.query(`INSERT INTO memories (owner_id, body) VALUES ($1, 'Keys in the top drawer')`, [id])
    people.push({ email, token, id })
  }
  const [leaving, staying] = people as [typeof people[0], typeof people[0]]
  const present = { users: 1, sessions: 1, messages: 1, memories: 1 }

  assertError(await deleteMe(leaving.token, { password: WRONG }), 403, 'WRONG_PASSWORD')
  assertError(await deleteMe(leaving.token, { password: PASSWORD, ownerId: staying.id }), 400, 'INVALID_INPUT')
  assert.deepEqual(await counts(leaving.id), present)

  assert.equal((await deleteMe(leaving.token, { password: PASSWORD })).status, 204)
  assert.deepEqual(await counts(leaving.id), { users: 0, sessions: 0, messages: 0, memories: 0 })
  assert.deepEqual(await counts(staying.id), present)
  assertError(await logout(leaving.token), 401, 'UNAUTHORIZED')
  assertError(await login(leaving.email), 401, 'UNAUTHORIZED')
})

test('unknown routes return 404', async () => {
  assertError(await request(app).get('/v1/nothing'), 404, 'NOT_FOUND')
  assertError(await request(app).get('/v1/login'), 404, 'NOT_FOUND')
})

test('a database failure is safe, uses no login attempts and logs no input', async t => {
  const log = t.mock.method(console, 'error', () => {})
  const email = newEmail()
  const query = t.mock.method(pool, 'query', async () => {
    throw Object.assign(new Error(`secret detail ${email} ${PASSWORD}`), { code: '08006' })
  })
  for (let i = 0; i < 6; i++) {
    const response = await login(email)
    assertError(response, 500, 'INTERNAL')
    assert.doesNotMatch(response.text, /secret/)
  }
  query.mock.restore()
  assert.equal(log.mock.callCount(), 6)
  const output = log.mock.calls.flatMap(call => call.arguments).join('\n')
  assert.match(output, /08006/)
  assert.ok(!output.includes(email) && !output.includes(PASSWORD))
})
