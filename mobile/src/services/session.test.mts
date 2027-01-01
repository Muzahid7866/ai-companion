import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { fixture } from '../../fixture/auth.mts'
import { createApi, ApiError } from './api.ts'
import { createSession, StorageError } from './session.ts'
import { confirmError, emailError, passwordError, passwordHint } from './validation.ts'

const email = 'tester@example.test'
const password = 'fictional-12'
const origin = 'https://example.test'
function vault() {
  let record: string | null = null
  return {
    read: async () => record,
    save: async (value: string) => { record = value },
    clear: async () => { record = null },
  }
}
const status = (expected: number) => (e: unknown) => e instanceof ApiError && e.status === expected

test('a 403 deletion recheck keeps the current session and makes one request', async () => {
  const store = vault()
  const session = { token: 'synthetic', expiresAt: new Date(Date.now() + 60000).toISOString() }
  await store.save(JSON.stringify({ origin, session }))
  let calls = 0
  const client = createSession(origin, store, async (url, options) => {
    calls++
    assert.equal(url, origin + '/v1/me')
    assert.equal(options?.method, 'DELETE')
    return Response.json({ error: { code: 'WRONG_PASSWORD', message: 'Incorrect' } }, { status: 403 })
  })
  await assert.rejects(client.end(session, password), status(403))
  assert.deepEqual(await client.restore(), session)
  assert.equal(calls, 1)
})

test('email and password boundaries including Unicode and outer spaces', () => {
  assert.equal(emailError(' tester@example.test '), '')
  assert.equal(confirmError('twelve-chars', 'twelve-chars'), '')
  for (const other of ['', 'Twelve-chars', 'twelve-chars ']) assert.ok(confirmError('twelve-chars', other))
  for (const bad of ['', 'a@', 'two words@example.test', 'a@b..c', '.a@b.test', 'a..b@c.test', 'a@-b.test', 'a@b.test@d.test']) assert.ok(emailError(bad))
  for (const length of [11, 12, 128, 129]) {
    assert.equal(!passwordError('🌱'.repeat(length)), length === 12 || length === 128)
  }
  assert.ok(passwordError(' ' + password))
})

test('fixture accepts registration, rejects bad credentials, isolates accounts and revokes sessions', async t => {
  let now = Date.now()
  const server = fixture(() => now).listen(0, '127.0.0.1')
  t.after(() => { server.close() })
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const base = 'http://127.0.0.1:' + address.port
  const store = vault()
  const client = createSession(base, store)
  const first = await client.authenticate('register', ' TESTER@example.test ', password)
  assert.equal(Date.parse(first.expiresAt), now + 86400000)
  assert.deepEqual(await createSession(base, store).restore(), first)
  assert.ok(!(await store.read())?.includes(password))
  await assert.rejects(client.authenticate('register', email, password), status(409))
  await assert.rejects(client.authenticate('login', email, password + 'x'), status(401))
  assert.deepEqual(await client.restore(), first)
  await client.end(first)
  assert.equal(await store.read(), null)
  await assert.rejects(createApi(base, () => first.token).logout(), status(401))

  const second = await client.authenticate('login', email, password)
  const other = createSession(base, vault())
  const separate = await other.authenticate('register', 'other@example.test', password)
  await assert.rejects(client.end(second, password + 'x'),
    e => e instanceof ApiError && e.status === 403 && e.code === 'WRONG_PASSWORD')
  assert.deepEqual(await client.restore(), second)
  assert.deepEqual((await createApi(base, () => second.token).notes()).items, [])
  const third = await client.authenticate('login', email, password)
  await client.end(third, password)
  assert.equal(await store.read(), null)
  await assert.rejects(createApi(base, () => second.token).logout(), status(401))
  await assert.rejects(client.authenticate('login', email, password), status(401))
  await other.end(separate)
  const last = await other.authenticate('login', 'other@example.test', password)
  now += 86400000
  await assert.rejects(other.end(last), status(401))
  assert.equal(await other.restore(), null)
})

test('corrupt, expired and cross-origin records are cleared', async () => {
  const store = vault()
  for (const raw of ['bad JSON', JSON.stringify({ origin, session: { token: 'test', expiresAt: new Date(0).toISOString() } }),
    JSON.stringify({ origin: 'https://other.test', session: { token: 'test', expiresAt: new Date(Date.now()+100000).toISOString() } })]) {
    await store.save(raw)
    assert.equal(await createSession(origin, store).restore(), null)
    assert.equal(await store.read(), null)
  }
})

test('no automatic write retry, failed network preserves session, empty protected 401 clears it', async () => {
  const store = vault()
  let calls = 0
  const session = { token: 'synthetic', expiresAt: new Date(Date.now()+100000).toISOString() }
  const client = createSession(origin, store, async (url, init) => {
    calls++
    if (calls === 1) {
      assert.equal(url, origin + '/v1/login')
      assert.equal(new Headers(init?.headers).has('Authorization'), false)
      return Response.json(session)
    }
    assert.equal(url, origin + '/v1/me')
    assert.equal(init?.method, 'DELETE')
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer synthetic')
    assert.deepEqual(JSON.parse(String(init?.body)), { password })
    if (calls === 2) throw new Error('offline')
    return new Response(null, { status: 401 })
  })
  await assert.rejects(client.authenticate('register', email, 'short'))
  await client.authenticate('login', email, password)
  await assert.rejects(client.end(session, password), /offline/)
  assert.equal(calls, 2)
  assert.deepEqual(await client.restore(), { ...session, email })
  await assert.rejects(client.end(session, password), status(401))
  assert.equal(await client.restore(), null)
  assert.equal(calls, 3)
})

test('secure storage failure does not return a signed-in session', async () => {
  const store = vault()
  store.save = async () => { throw new Error() }
  const client = createSession(origin, store, async () =>
    Response.json({ token: 'synthetic', expiresAt: new Date(Date.now()+100000).toISOString() }))
  await assert.rejects(client.authenticate('login', email, password), StorageError)
  assert.equal(await client.restore(), null)
})

test('registration hint follows the same Unicode and space rules as submission', () => {
  assert.equal(passwordHint(''), 'Use 12–128 characters.')
  assert.equal(passwordHint('🌱'.repeat(11)), '11 / 12 minimum · 1 more needed')
  assert.equal(passwordHint('🌱'.repeat(12)), '12 / 128 characters')
  for (const value of [' leading space', 'trailing space ', 'a'.repeat(129)]) {
    assert.equal(passwordHint(value), passwordError(value))
  }
})
