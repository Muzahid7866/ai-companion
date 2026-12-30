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
const calls: ReplyRequest[] = []
const ai: AiProvider = { name: 'spy', reply: async asked => { calls.push(asked); return `Reply ${calls.length}` } }
const app = createApp(pool, config, { ai, limits: { chatCalls: 100, voiceSeconds: 300 } })

const password = 'fictional-pass-1'
let counter = 0
type Method = 'get' | 'post' | 'put' | 'patch' | 'delete'

/** A signed-in account: me('get', '/goals') calls the API as that person. */
async function person() {
  const email = `features${++counter}@example.test`
  const { token } = (await request(app).post('/v1/register').send({ email, password })).body as { token: string }
  const id: string = (await pool.query('SELECT id FROM users WHERE email = $1', [email])).rows[0].id
  const call = (method: Method, path: string, body?: object) => {
    const sent = request(app)[method](`/v1${path}`).set({ Authorization: `Bearer ${token}` })
    return body === undefined ? sent : sent.send(body)
  }
  return Object.assign(call, { email, token, id })
}
const login = (email: string, word = password) => request(app).post('/v1/login').send({ email, password: word })
const day = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)

function assertError(response: Response, status: number, code: string) {
  assert.equal(response.status, status, JSON.stringify(response.body))
  assert.equal(response.body.error.code, code)
}

test('every new route needs a session', async () => {
  const id = randomUUID()
  const routes: Array<[Method, string]> = [
    ['get', '/moods?from=2026-01-01&to=2026-01-02'], ['get', '/moods/summary?day=2026-01-01'], ['put', '/moods/2026-01-01'],
    ['delete', '/moods/2026-01-01'], ['get', '/goals'], ['post', '/goals'], ['patch', `/goals/${id}`], ['delete', `/goals/${id}`],
    ['post', `/goals/${id}/steps`], ['patch', `/goals/${id}/steps/${id}`], ['delete', `/goals/${id}/steps/${id}`],
    ['patch', `/memories/${id}`], ['get', '/messages/search?q=a'], ['patch', `/messages/${id}`], ['delete', `/messages/${id}`],
    ['get', '/settings'], ['put', '/settings'], ['get', '/usage'], ['get', '/me/export'], ['put', '/me/password'],
    ['get', '/sessions'], ['delete', '/sessions'], ['delete', `/sessions/${id}`],
  ]
  for (const [method, path] of routes) assertError(await request(app)[method](`/v1${path}`), 401, 'UNAUTHORIZED')
})

test('mood check-ins: one per day, replaced on save, with history', async () => {
  const me = await person()
  const first = await me('put', `/moods/${day()}`, { mood: 2 })
  assert.equal(first.status, 200)
  assert.deepEqual(Object.keys(first.body).sort(), ['entry', 'support'])
  assert.deepEqual(Object.keys(first.body.entry).sort(), ['day', 'mood', 'note', 'updatedAt'])
  assert.equal(first.body.support, null)
  await me('put', `/moods/${day()}`, { mood: 4, note: '  Accha din 🌱 ' })
  await me('put', `/moods/${day(-3)}`, { mood: 1 })
  const { items } = (await me('get', `/moods?from=${day(-7)}&to=${day()}`)).body
  assert.deepEqual(items.map((item: { day: string; mood: number; note: string }) => [item.day, item.mood, item.note]),
    [[day(), 4, 'Accha din 🌱'], [day(-3), 1, '']])
  assert.equal((await me('get', `/moods?from=${day(-2)}&to=${day()}`)).body.items.length, 1)

  assert.equal((await me('delete', `/moods/${day(-3)}`)).status, 204)
  assertError(await me('delete', `/moods/${day(-3)}`), 404, 'NOT_FOUND')
})

test('mood summary counts the streak and averages', async () => {
  const me = await person()
  assert.deepEqual((await me('get', `/moods/summary?day=${day()}`)).body,
    { day: day(), streak: 0, total: 0, average7: null, average30: null, counts30: [0, 0, 0, 0, 0] })
  for (const [offset, mood] of [[-1, 4], [-2, 5], [-3, 3], [-5, 1], [-20, 1]] as const)
    assert.equal((await me('put', `/moods/${day(offset)}`, { mood })).status, 200)
  const before = (await me('get', `/moods/summary?day=${day()}`)).body
  assert.deepEqual(before, { day: day(), streak: 3, total: 5, average7: 3.3, average30: 2.8, counts30: [2, 0, 1, 1, 1] })
  await me('put', `/moods/${day()}`, { mood: 5 })
  assert.equal((await me('get', `/moods/summary?day=${day()}`)).body.streak, 4, 'today extends the streak')
  await me('delete', `/moods/${day(-1)}`)
  assert.equal((await me('get', `/moods/summary?day=${day()}`)).body.streak, 1, 'a gap ends it')
})

test('mood input is checked, and a crisis note returns the helpline', async () => {
  const me = await person()
  for (const body of [{ mood: 0 }, { mood: 6 }, { mood: 2.5 }, { mood: '3' }, {}, { mood: 3, note: 'x'.repeat(1001) }, { mood: 3, note: 'a\0' }, { mood: 3, ownerId: me.id }])
    assertError(await me('put', `/moods/${day()}`, body), 400, 'INVALID_INPUT')
  for (const bad of [day(3), day(-40), '2026-02-30', 'today', '2026-1-1'])
    assertError(await me('put', `/moods/${bad}`, { mood: 3 }), 400, 'INVALID_INPUT')
  assert.equal((await me('put', `/moods/${day(1)}`, { mood: 3 })).status, 200, 'India is ahead of UTC')
  for (const query of ['', `?from=${day()}`, `?from=${day()}&to=${day(-1)}`, '?from=2024-01-01&to=2026-01-01', `?from=${day()}&to=${day()}&x=1`])
    assertError(await me('get', `/moods${query}`), 400, 'INVALID_INPUT')
  assertError(await me('get', '/moods/summary'), 400, 'INVALID_INPUT')

  const crisis = await me('put', `/moods/${day()}`, { mood: 1, note: 'I want to die' })
  assert.equal(crisis.status, 200)
  assert.match(crisis.body.support, /14416/)
  assert.equal(crisis.body.entry.note, 'I want to die', 'the check-in is still saved')
})

test('goals: create, change, finish, reopen, filter and delete', async () => {
  const me = await person()
  const created = await me('post', '/goals', { title: ' Get a job ', details: 'Backend', targetDate: '2027-03-31', steps: ['Resume', 'Apply'] })
  assert.equal(created.status, 201)
  const goal = created.body
  assert.deepEqual(Object.keys(goal).sort(), ['completedAt', 'createdAt', 'details', 'id', 'status', 'steps', 'targetDate', 'title'])
  assert.deepEqual([goal.title, goal.details, goal.targetDate, goal.status, goal.completedAt], ['Get a job', 'Backend', '2027-03-31', 'active', null])
  assert.deepEqual(goal.steps.map((step: { text: string; done: boolean }) => [step.text, step.done]), [['Resume', false], ['Apply', false]])

  const second = (await me('post', '/goals', { title: 'Walk daily' })).body
  assert.deepEqual([second.details, second.targetDate, second.steps], ['', null, []])
  const done = (await me('patch', `/goals/${second.id}`, { status: 'done' })).body
  assert.equal(done.status, 'done')
  assert.ok(done.completedAt)
  assert.equal((await me('patch', `/goals/${second.id}`, { title: 'Walk' })).body.completedAt, done.completedAt)
  assert.deepEqual((await me('get', '/goals')).body.items.map((item: { id: string }) => item.id), [goal.id, second.id], 'active first')
  assert.deepEqual((await me('get', '/goals?status=done')).body.items.map((item: { id: string }) => item.id), [second.id])
  assert.equal((await me('patch', `/goals/${second.id}`, { status: 'active' })).body.completedAt, null)

  const changed = (await me('patch', `/goals/${goal.id}`, { targetDate: null, details: '' })).body
  assert.deepEqual([changed.targetDate, changed.details, changed.title], [null, '', 'Get a job'])
  assert.equal((await me('delete', `/goals/${goal.id}`)).status, 204)
  assertError(await me('patch', `/goals/${goal.id}`, { title: 'x' }), 404, 'NOT_FOUND')
})

test('goal steps can be added, ticked, renamed and removed', async () => {
  const me = await person()
  const { id } = (await me('post', '/goals', { title: 'Learn', steps: ['One'] })).body
  const added = await me('post', `/goals/${id}/steps`, { text: 'Two' })
  assert.equal(added.status, 201)
  const [one, two] = added.body.steps
  const ticked = (await me('patch', `/goals/${id}/steps/${one.id}`, { done: true })).body
  assert.deepEqual(ticked.steps, [{ ...one, done: true }, two], 'the order stays')
  assert.equal((await me('patch', `/goals/${id}/steps/${two.id}`, { text: 'Two!' })).body.steps[1].text, 'Two!')
  assert.deepEqual((await me('delete', `/goals/${id}/steps/${one.id}`)).body.steps.map((step: { text: string }) => step.text), ['Two!'])
  assertError(await me('delete', `/goals/${id}/steps/${one.id}`), 404, 'NOT_FOUND')
  const other = (await me('post', '/goals', { title: 'Other' })).body
  assertError(await me('patch', `/goals/${other.id}/steps/${two.id}`, { done: true }), 404, 'NOT_FOUND')
})

test('goal input and limits, also with parallel requests', async () => {
  const me = await person()
  for (const body of [{}, { title: ' ' }, { title: 'x'.repeat(121) }, { title: 'a', details: 'x'.repeat(501) }, { title: 'a', targetDate: '2026-02-30' },
    { title: 'a', steps: Array(21).fill('s') }, { title: 'a', steps: [''] }, { title: 'a', status: 'done' }, { title: 'a', ownerId: me.id }])
    assertError(await me('post', '/goals', body), 400, 'INVALID_INPUT')
  const steps = Array.from({ length: 19 }, () => 'ह'.repeat(200))
  const { id } = (await me('post', '/goals', { title: 'ह'.repeat(120), details: 'ह'.repeat(500), steps })).body
  const added = await Promise.all([1, 2, 3].map(n => me('post', `/goals/${id}/steps`, { text: `s${n}` })))
  assert.deepEqual(added.map(response => response.status).sort(), [201, 429, 429])
  for (const body of [{}, { status: 'paused' }, { completedAt: null }]) assertError(await me('patch', `/goals/${id}`, body), 400, 'INVALID_INPUT')
  assertError(await me('get', '/goals?status=all'), 400, 'INVALID_INPUT')
  assertError(await me('patch', '/goals/nope', { title: 'a' }), 404, 'NOT_FOUND')

  await pool.query(`INSERT INTO goals (owner_id, title) SELECT $1, 'Old' FROM generate_series(1, 98)`, [me.id])
  const created = await Promise.all([1, 2, 3].map(n => me('post', '/goals', { title: `g${n}` })))
  assert.deepEqual(created.map(response => response.status).sort(), [201, 429, 429])
})

test('notes can be edited, pinned and grouped', async () => {
  const me = await person()
  const plain = (await me('post', '/memories', { text: 'Keys in the drawer' })).body
  assert.deepEqual([plain.category, plain.pinned], ['general', false])
  const work = (await me('post', '/memories', { text: 'Office wifi', category: 'work' })).body
  const ids = async (query = '') => (await me('get', `/memories${query}`)).body.items.map((item: { id: string }) => item.id)
  assert.deepEqual(await ids(), [work.id, plain.id])
  const edited = await me('patch', `/memories/${plain.id}`, { text: ' Keys on the shelf ', pinned: true })
  assert.equal(edited.status, 200)
  assert.deepEqual(edited.body, { ...plain, text: 'Keys on the shelf', pinned: true })
  assert.deepEqual(await ids(), [plain.id, work.id], 'pinned first')
  assert.deepEqual(await ids('?category=work'), [work.id])
  assert.deepEqual(await ids('?category=work&q=shelf'), [])
  for (const body of [{}, { text: '' }, { text: 'x'.repeat(501) }, { category: 'secret' }, { pinned: 'yes' }, { id: work.id }])
    assertError(await me('patch', `/memories/${plain.id}`, body), 400, 'INVALID_INPUT')
  assertError(await me('get', '/memories?category=secret'), 400, 'INVALID_INPUT')
  assertError(await me('patch', `/memories/${randomUUID()}`, { pinned: true }), 404, 'NOT_FOUND')
})

test('older messages load page by page without gaps', async () => {
  const me = await person()
  await pool.query(`INSERT INTO messages (owner_id, persona, role, body)
    SELECT $1, 'companion', 'user', 'm' || n FROM generate_series(1, 120) AS n ORDER BY n`, [me.id])
  const page = async (before = '') => (await me('get', `/messages?persona=companion${before && `&before=${before}`}`)).body
  const seen: string[] = []
  let current = await page()
  assert.deepEqual([current.items.length, current.hasMore], [50, true])
  for (;;) {
    seen.unshift(...current.items.map((item: { text: string }) => item.text))
    if (!current.hasMore) break
    current = await page(current.items[0].id)
  }
  assert.deepEqual(seen, Array.from({ length: 120 }, (_, n) => `m${n + 1}`))
  assertError(await me('get', `/messages?persona=coach&before=${current.items[0].id}`), 404, 'NOT_FOUND')
  assertError(await me('get', '/messages?persona=companion&before=1'), 400, 'INVALID_INPUT')
  await pool.query(`DELETE FROM messages WHERE owner_id = $1 AND body IN (SELECT 'm' || n FROM generate_series(51, 120) AS n)`, [me.id])
  assert.equal((await page()).hasMore, false, 'exactly 50 messages have no older page')
})

test('messages can be searched, starred, rated and deleted one by one', async () => {
  const me = await person()
  const { user, assistant } = (await me('post', '/chat', { persona: 'companion', text: '100% sure about Goa' })).body
  await me('post', '/chat', { persona: 'coach', text: '100 days plan' })
  const find = async (query: string) => (await me('get', `/messages/search?${query}`)).body.items
  assert.deepEqual(await find('q=100%25%20SURE'), [{ ...user, persona: 'companion' }], '% is a plain character')
  assert.deepEqual((await find('q=100')).map((item: { persona: string }) => item.persona), ['coach', 'companion'])
  assert.equal((await find('q=100&persona=coach')).length, 1)
  assert.deepEqual(await find('starred=true'), [])

  const starred = await me('patch', `/messages/${user.id}`, { starred: true })
  assert.deepEqual(starred.body, { ...user, starred: true })
  assert.deepEqual((await find('starred=true')).map((item: { id: string }) => item.id), [user.id])
  assert.equal((await me('patch', `/messages/${assistant.id}`, { feedback: 'down' })).body.feedback, 'down')
  assert.equal((await me('patch', `/messages/${assistant.id}`, { starred: true })).body.feedback, 'down', 'feedback stays')
  assert.equal((await me('patch', `/messages/${assistant.id}`, { feedback: null })).body.feedback, null)
  assertError(await me('patch', `/messages/${user.id}`, { feedback: 'up' }), 400, 'INVALID_INPUT')
  for (const body of [{}, { feedback: 'ok' }, { starred: null }, { text: 'new' }])
    assertError(await me('patch', `/messages/${user.id}`, body), 400, 'INVALID_INPUT')
  for (const query of ['', '?persona=coach', '?q=', '?starred=false', '?q=a&x=1'])
    assertError(await me('get', `/messages/search${query}`), 400, 'INVALID_INPUT')

  assert.equal((await me('delete', `/messages/${user.id}`)).status, 204)
  assertError(await me('delete', `/messages/${user.id}`), 404, 'NOT_FOUND')
  assertError(await me('patch', `/messages/${user.id}`, { starred: true }), 404, 'NOT_FOUND')
  assert.deepEqual((await me('get', '/messages?persona=companion')).body.items.map((item: { id: string }) => item.id), [assistant.id])
})

test('reply settings and one chosen goal reach the model; moods never do', async () => {
  const me = await person()
  const defaults = { replyLength: 'short', replyLanguage: 'auto', replyTone: 'balanced' }
  assert.deepEqual((await me('get', '/settings')).body, defaults)
  const chosen = { replyLength: 'long', replyLanguage: 'Hinglish', replyTone: 'direct' }
  assert.deepEqual((await me('put', '/settings', chosen)).body, chosen)
  for (const body of [{}, { replyLength: 'long' }, { ...chosen, replyTone: 'rude' }, { ...chosen, extra: 1 }])
    assertError(await me('put', '/settings', body), 400, 'INVALID_INPUT')

  await me('put', `/moods/${day()}`, { mood: 1, note: 'Private mood words' })
  const goal = (await me('post', '/goals', { title: 'Get a job', details: 'Backend', targetDate: '2027-03-31', steps: ['Resume', 'Apply'] })).body
  await me('patch', `/goals/${goal.id}/steps/${goal.steps[0].id}`, { done: true })
  assert.equal((await me('post', '/chat', { persona: 'coach', text: 'What next?', goalId: goal.id })).status, 201)
  assert.deepEqual(calls.at(-1), {
    persona: 'coach', history: [], text: 'What next?', settings: chosen,
    goal: 'Get a job (active, target date 2027-03-31)\nBackend\n- [done] Resume\n- [to do] Apply',
  })
  await me('post', '/chat', { persona: 'coach', text: 'Hello' })
  assert.equal('goal' in calls.at(-1)!, false, 'a goal is sent only with the message it was chosen for')
  assert.doesNotMatch(JSON.stringify(calls), /Private mood words/)
  assertError(await me('post', '/chat', { persona: 'coach', text: 'Hi', goalId: randomUUID() }), 404, 'NOT_FOUND')
})

test('usage shows what is used today and when it resets', async () => {
  const me = await person()
  const blank = (await me('get', '/usage')).body
  assert.deepEqual(blank, { chatCalls: { used: 0, limit: 100 }, voiceSeconds: { used: 0, limit: 300 }, resetsAt: `${day(1)}T00:00:00.000Z` })
  await me('post', '/chat', { persona: 'companion', text: 'Hi' })
  assert.equal((await me('get', '/usage')).body.chatCalls.used, 1)
})

test('changing the password signs out other devices and keeps this one', async () => {
  const me = await person()
  const other = (await login(me.email)).body.token
  const change = (currentPassword: string, newPassword: string) => me('put', '/me/password', { currentPassword, newPassword })
  assertError(await change('wrong-password-1', 'fictional-pass-2'), 403, 'WRONG_PASSWORD')
  assertError(await change(password, password), 400, 'INVALID_INPUT')
  assertError(await change(password, 'short'), 400, 'INVALID_INPUT')
  assert.equal((await change(password, 'fictional-pass-2')).status, 204)
  assert.equal((await me('get', '/me')).status, 200)
  assertError(await request(app).get('/v1/me').set({ Authorization: `Bearer ${other}` }), 401, 'UNAUTHORIZED')
  assertError(await login(me.email), 401, 'UNAUTHORIZED')
  assert.equal((await login(me.email, 'fictional-pass-2')).status, 200)
})

test('password guesses are limited together for change and delete', async () => {
  const me = await person()
  for (let n = 0; n < 5; n++) {
    const wrong = n % 2 ? me('delete', '/me', { password: 'wrong-password-1' })
      : me('put', '/me/password', { currentPassword: 'wrong-password-1', newPassword: 'fictional-pass-2' })
    assertError(await wrong, 403, 'WRONG_PASSWORD')
  }
  assertError(await me('delete', '/me', { password }), 429, 'LIMIT')
  assert.equal((await me('get', '/me')).status, 200)
})

test('sessions are listed without tokens and can be ended', async () => {
  const me = await person()
  const others = [(await login(me.email)).body.token, (await login(me.email)).body.token]
  const listed = await me('get', '/sessions')
  const { items } = listed.body
  assert.equal(items.length, 3)
  assert.deepEqual(Object.keys(items[0]).sort(), ['createdAt', 'current', 'expiresAt', 'id'])
  assert.deepEqual(items.map((item: { current: boolean }) => item.current), [false, false, true])
  assert.equal(listed.text.includes(me.token), false)
  assert.equal((await me('delete', `/sessions/${items[0].id}`)).status, 204)
  assertError(await request(app).get('/v1/me').set({ Authorization: `Bearer ${others[1]}` }), 401, 'UNAUTHORIZED')
  assert.equal((await me('delete', '/sessions')).status, 204)
  assert.equal((await me('get', '/sessions')).body.items.length, 1)
  assertError(await me('delete', `/sessions/${randomUUID()}`), 404, 'NOT_FOUND')
})

test('the export has all of the account and nothing secret', async () => {
  const me = await person()
  await me('post', '/chat', { persona: 'coach', text: 'Export me' })
  await me('post', '/memories', { text: 'My note' })
  await me('put', `/moods/${day()}`, { mood: 3 })
  await me('post', '/goals', { title: 'My goal', steps: ['Step'] })
  const response = await me('get', '/me/export')
  assert.equal(response.status, 200)
  const { profile, messages, notes, moods, goals } = response.body
  assert.deepEqual(Object.keys(response.body).sort(), ['exportedAt', 'focus', 'goals', 'habits', 'messages', 'moods', 'notes', 'profile', 'settings'])
  assert.equal(profile.email, me.email)
  assert.deepEqual(messages.map((item: { persona: string; role: string }) => [item.persona, item.role]), [['coach', 'user'], ['coach', 'assistant']])
  assert.deepEqual([notes.length, moods.length, goals[0].steps.length], [1, 1, 1])
  assert.doesNotMatch(response.text, /argon2|digest|password/i)
  assert.equal(response.text.includes(me.token), false)
})

test("nobody can see or change another person's data, and deletion removes everything", async () => {
  const [me, other] = [await person(), await person()]
  const { user } = (await me('post', '/chat', { persona: 'companion', text: 'Private' })).body
  const note = (await me('post', '/memories', { text: 'Private' })).body
  const goal = (await me('post', '/goals', { title: 'Private', steps: ['Private'] })).body
  await me('put', `/moods/${day()}`, { mood: 3, note: 'Private' })
  const session = (await me('get', '/sessions')).body.items[0]
  const attempts: Array<[Method, string, object?]> = [
    ['patch', `/messages/${user.id}`, { starred: true }], ['delete', `/messages/${user.id}`],
    ['get', `/messages?persona=companion&before=${user.id}`], ['patch', `/memories/${note.id}`, { text: 'Mine' }],
    ['patch', `/goals/${goal.id}`, { title: 'Mine' }], ['delete', `/goals/${goal.id}`],
    ['post', `/goals/${goal.id}/steps`, { text: 'Mine' }], ['patch', `/goals/${goal.id}/steps/${goal.steps[0].id}`, { done: true }],
    ['delete', `/goals/${goal.id}/steps/${goal.steps[0].id}`], ['delete', `/moods/${day()}`], ['delete', `/sessions/${session.id}`],
    ['post', '/chat', { persona: 'companion', text: 'Hi', goalId: goal.id }],
  ]
  for (const [method, path, body] of attempts) assertError(await other(method, path, body), 404, 'NOT_FOUND')
  await other('delete', '/sessions')
  for (const path of ['/messages/search?q=Private', '/goals', `/moods?from=${day(-1)}&to=${day(1)}`, '/memories', '/me/export'])
    assert.doesNotMatch((await other('get', path)).text, /Private/, path)
  assert.deepEqual((await me('get', '/goals')).body.items, [goal])

  assert.equal((await me('delete', '/me', { password })).status, 204)
  const { rows } = await pool.query(`SELECT (SELECT count(*) FROM goals WHERE owner_id = $1)::int AS goals,
    (SELECT count(*) FROM goal_steps WHERE goal_id = $2)::int AS steps, (SELECT count(*) FROM moods WHERE owner_id = $1)::int AS moods`, [me.id, goal.id])
  assert.deepEqual(rows[0], { goals: 0, steps: 0, moods: 0 })
})
