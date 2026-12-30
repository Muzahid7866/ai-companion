import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, test } from 'node:test'
import request, { type Response } from 'supertest'
import { createApp } from '../src/app.ts'
import { bestStreak, currentStreak } from '../src/lib/days.ts'
import { openTestDatabase } from './database.ts'

const pool = await openTestDatabase()
after(() => pool.end())
const app = createApp(pool, { SESSION_TTL_HOURS: 24, LOGIN_MAX_ATTEMPTS: 5, LOGIN_WINDOW_MINUTES: 15 })

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete'
const password = 'fictional-pass-1'
let counter = 0

async function person() {
  const email = `habits${++counter}@example.test`
  const { token } = (await request(app).post('/v1/register').send({ email, password })).body as { token: string }
  const id: string = (await pool.query('SELECT id FROM users WHERE email = $1', [email])).rows[0].id
  const call = (method: Method, path: string, body?: object) => {
    const sent = request(app)[method](`/v1${path}`).set({ Authorization: `Bearer ${token}` })
    return body === undefined ? sent : sent.send(body)
  }
  return Object.assign(call, { id })
}
const day = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)

function assertError(response: Response, status: number, code: string) {
  assert.equal(response.status, status, JSON.stringify(response.body))
  assert.equal(response.body.error.code, code)
}

test('streaks count days in a row, across months, with an open last day', () => {
  assert.equal(currentStreak([], '2026-03-01'), 0)
  assert.equal(currentStreak(['2026-03-01', '2026-02-28', '2026-02-26'], '2026-03-01'), 2)
  assert.equal(currentStreak(['2026-02-28', '2026-02-27'], '2026-03-01'), 2)
  assert.equal(currentStreak(['2026-02-27'], '2026-03-01'), 0)
  assert.equal(bestStreak([]), 0)
  assert.equal(bestStreak(['2026-03-09', '2026-03-02', '2026-03-01', '2026-02-28', '2026-02-01']), 3)
})

test('the new routes need a session', async () => {
  const id = randomUUID()
  const routes: Array<[Method, string]> = [
    ['get', `/habits?day=${day()}`], ['post', '/habits'], ['patch', `/habits/${id}`], ['delete', `/habits/${id}`],
    ['put', `/habits/${id}/days/${day()}`], ['delete', `/habits/${id}/days/${day()}`],
    ['get', `/focus?from=${day()}&to=${day()}`], ['get', `/focus/summary?day=${day()}`], ['post', '/focus'],
    ['delete', `/focus/${id}`], ['get', `/review?day=${day()}`],
  ]
  for (const [method, path] of routes) assertError(await request(app)[method](`/v1${path}`), 401, 'UNAUTHORIZED')
})

test('habits: create, tick, untick, change and delete', async () => {
  const me = await person()
  const created = await me('post', '/habits', { title: '  Paani peena 💧 ', icon: 'water' })
  assert.equal(created.status, 201)
  assert.deepEqual(Object.keys(created.body).sort(), ['createdAt', 'icon', 'id', 'title'])
  assert.equal(created.body.title, 'Paani peena 💧')
  const { id } = created.body
  assert.equal((await me('post', '/habits', { title: 'Read' })).body.icon, 'star')

  for (const offset of [0, -1, -2, -5, -10, -11, -12, -13])
    assert.equal((await me('put', `/habits/${id}/days/${day(offset)}`)).status, 204)
  assert.equal((await me('put', `/habits/${id}/days/${day()}`)).status, 204, 'ticking twice is fine')
  const list = async (on = day()) => (await me('get', `/habits?day=${on}`)).body.items
  const [first, second] = await list()
  assert.deepEqual([first.id, first.streak, first.best, first.total], [id, 3, 4, 8])
  assert.deepEqual(first.week, [false, true, false, false, true, true, true])
  assert.deepEqual([second.streak, second.best, second.total, second.week], [0, 0, 0, Array(7).fill(false)])
  assert.equal((await list(day(-1)))[0].total, 7, 'later days are left out')

  assert.equal((await me('delete', `/habits/${id}/days/${day()}`)).status, 204)
  assert.equal((await me('delete', `/habits/${id}/days/${day()}`)).status, 204, 'clearing twice is fine')
  assert.equal((await list())[0].streak, 2, 'today is still open')

  assert.deepEqual((({ title, icon }) => [title, icon])((await me('patch', `/habits/${id}`, { icon: 'calm' })).body), ['Paani peena 💧', 'calm'])
  assert.equal((await me('delete', `/habits/${id}`)).status, 204)
  assert.equal((await list()).length, 1)
  assertError(await me('put', `/habits/${id}/days/${day()}`), 404, 'NOT_FOUND')
  assertError(await me('delete', `/habits/${id}/days/${day()}`), 404, 'NOT_FOUND')
})

test('habit input is checked, and 30 is the limit also in parallel', async () => {
  const me = await person()
  for (const body of [{}, { title: ' ' }, { title: 'x'.repeat(61) }, { title: 'a', icon: 'bomb' }, { title: 'a', ownerId: me.id }])
    assertError(await me('post', '/habits', body), 400, 'INVALID_INPUT')
  const { id } = (await me('post', '/habits', { title: 'Walk' })).body
  assertError(await me('patch', `/habits/${id}`, {}), 400, 'INVALID_INPUT')
  for (const bad of [day(3), day(-40), '2026-02-30', 'today'])
    assertError(await me('put', `/habits/${id}/days/${bad}`), 400, 'INVALID_INPUT')
  assertError(await me('put', `/habits/${id}/days/${day()}`, { done: true }), 400, 'INVALID_INPUT')
  assertError(await me('get', '/habits'), 400, 'INVALID_INPUT')
  assertError(await me('patch', '/habits/none', { title: 'x' }), 404, 'NOT_FOUND')
  await pool.query("INSERT INTO habits (owner_id, title) SELECT $1, 'Habit ' || n FROM generate_series(1, 27) n", [me.id])
  const added = await Promise.all([1, 2, 3, 4].map(n => me('post', '/habits', { title: `Extra ${n}` })))
  assert.deepEqual(added.map(response => response.status).sort(), [201, 201, 429, 429])
})

test('focus sessions add up per day and stop at 24 hours', async () => {
  const me = await person()
  const saved = await me('post', '/focus', { day: day(), minutes: 25 })
  assert.equal(saved.status, 201)
  assert.deepEqual(Object.keys(saved.body).sort(), ['createdAt', 'day', 'id', 'minutes'])
  await me('post', '/focus', { day: day(), minutes: 15 })
  await me('post', '/focus', { day: day(-1), minutes: 5 })
  await me('post', '/focus', { day: day(-9), minutes: 10 })
  assert.deepEqual((await me('get', `/focus/summary?day=${day()}`)).body,
    { day: day(), streak: 2, totalMinutes: 55, totalSessions: 4, week: [0, 0, 0, 0, 0, 5, 40] })
  assert.deepEqual((await me('get', `/focus?from=${day(-1)}&to=${day()}`)).body.items.map((item: { minutes: number }) => item.minutes), [15, 25, 5])

  assert.equal((await me('delete', `/focus/${saved.body.id}`)).status, 204)
  assertError(await me('delete', `/focus/${saved.body.id}`), 404, 'NOT_FOUND')
  for (const body of [{ day: day(), minutes: 0 }, { day: day(), minutes: 181 }, { day: day(), minutes: 1.5 }, { minutes: 5 }, { day: day(5), minutes: 5 }, { day: day(-40), minutes: 5 }])
    assertError(await me('post', '/focus', body), 400, 'INVALID_INPUT')
  assertError(await me('get', `/focus?from=${day()}&to=${day(-1)}`), 400, 'INVALID_INPUT')

  const many = await Promise.all(Array.from({ length: 10 }, () => me('post', '/focus', { day: day(-2), minutes: 180 })))
  assert.equal(many.filter(response => response.status === 201).length, 8)
  assertError(many.find(response => response.status !== 201)!, 429, 'LIMIT')
})

test('the weekly review compares two weeks and follows the local day', async () => {
  const me = await person()
  const zero = { moodAverage: null, checkIns: 0, habitsDone: 0, focusMinutes: 0, goalsDone: 0, notesSaved: 0, messagesSent: 0 }
  assert.deepEqual((await me('get', `/review?day=${day()}`)).body, { from: day(-6), to: day(), current: zero, previous: zero })

  for (const [offset, mood] of [[0, 5], [-6, 4], [-5, 4], [-7, 2], [-13, 1], [-14, 5]] as const)
    await me('put', `/moods/${day(offset)}`, { mood })
  const { id } = (await me('post', '/habits', { title: 'Walk' })).body
  for (const offset of [0, -3, -8]) await me('put', `/habits/${id}/days/${day(offset)}`)
  await me('post', '/focus', { day: day(-2), minutes: 25 })
  await me('post', '/focus', { day: day(-7), minutes: 15 })
  const goal = (await me('post', '/goals', { title: 'Apply' })).body
  await me('patch', `/goals/${goal.id}`, { status: 'done' })
  await me('post', '/memories', { text: 'Keys in the drawer' })
  await me('post', '/chat', { persona: 'companion', text: 'Namaste' })
  assert.deepEqual((await me('get', `/review?day=${day()}`)).body, {
    from: day(-6), to: day(),
    current: { moodAverage: 4.3, checkIns: 3, habitsDone: 2, focusMinutes: 25, goalsDone: 1, notesSaved: 1, messagesSent: 1 },
    previous: { ...zero, moodAverage: 1.5, checkIns: 2, habitsDone: 1, focusMinutes: 15 },
  })

  // 20:00 UTC on the 7th is already the 8th in India (UTC+5:30).
  await pool.query("UPDATE memories SET created_at = '2026-06-07T20:00:00Z' WHERE owner_id = $1", [me.id])
  const notes = async (query: string) => {
    const { current, previous } = (await me('get', `/review?${query}`)).body
    return [current.notesSaved, previous.notesSaved]
  }
  assert.deepEqual(await notes('day=2026-06-14'), [0, 1])
  assert.deepEqual(await notes('day=2026-06-14&offset=330'), [1, 0])
  assert.deepEqual(await notes('day=2026-06-07&offset=-300'), [1, 0])
  for (const query of ['', '?day=x', `?day=${day()}&offset=900`, `?day=${day()}&offset=1.5`, `?day=${day()}&offset=`, `?day=${day()}&x=1`])
    assertError(await me('get', `/review${query}`), 400, 'INVALID_INPUT')
})

test("nobody reaches another person's habits or focus; export and account deletion include them", async () => {
  const [me, other] = [await person(), await person()]
  const habit = (await me('post', '/habits', { title: 'Private habit' })).body
  await me('put', `/habits/${habit.id}/days/${day()}`)
  const session = (await me('post', '/focus', { day: day(), minutes: 25 })).body
  assertError(await other('patch', `/habits/${habit.id}`, { title: 'x' }), 404, 'NOT_FOUND')
  assertError(await other('delete', `/habits/${habit.id}`), 404, 'NOT_FOUND')
  assertError(await other('put', `/habits/${habit.id}/days/${day(-1)}`), 404, 'NOT_FOUND')
  assertError(await other('delete', `/habits/${habit.id}/days/${day()}`), 404, 'NOT_FOUND')
  assertError(await other('delete', `/focus/${session.id}`), 404, 'NOT_FOUND')
  assert.deepEqual((await other('get', `/habits?day=${day()}`)).body.items, [])
  assert.deepEqual((await other('get', `/focus?from=${day(-1)}&to=${day()}`)).body.items, [])
  assert.equal((await other('get', `/focus/summary?day=${day()}`)).body.totalMinutes, 0)
  const { habitsDone, focusMinutes } = (await other('get', `/review?day=${day()}`)).body.current
  assert.deepEqual([habitsDone, focusMinutes], [0, 0])

  const copy = (await me('get', '/me/export')).body
  assert.deepEqual(copy.habits, [{ ...habit, days: [day()] }])
  assert.deepEqual(copy.focus, [session])
  assert.equal((await me('delete', '/me', { password })).status, 204)
  assert.equal((await pool.query('SELECT 1 FROM habits WHERE id = $1', [habit.id])).rowCount, 0)
  assert.equal((await pool.query('SELECT 1 FROM habit_days WHERE habit_id = $1', [habit.id])).rowCount, 0)
  assert.equal((await pool.query('SELECT 1 FROM focus_sessions WHERE id = $1', [session.id])).rowCount, 0)
})
