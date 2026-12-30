import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApi } from './api.ts'
import { dueLabel, goalError, progress, stepLines } from './goals.ts'
import { findNotes } from './history.ts'
import { dayName, localDay, recentDays, shiftDay } from './moods.ts'

const step = (done: boolean) => ({ id: 's', text: 'Step', done })

test('days follow the phone calendar across months and years', () => {
  assert.equal(localDay(new Date(2026, 11, 29, 0, 5)), '2026-12-29')
  assert.equal(localDay(new Date(2026, 11, 29, 23, 55)), '2026-12-29')
  assert.equal(shiftDay('2026-12-31', 1), '2027-01-01')
  assert.equal(shiftDay('2028-03-01', -1), '2028-02-29')
  assert.equal(dayName('2026-12-28', '2026-12-29'), 'Yesterday')
  const entry = { day: '2026-12-28', mood: 4, note: '', updatedAt: '2026-12-28T10:00:00.000Z' }
  assert.deepEqual(recentDays([entry], '2026-12-29', 3),
    [{ day: '2026-12-27', entry: undefined }, { day: '2026-12-28', entry }, { day: '2026-12-29', entry: undefined }])
})

test('goal progress and due labels', () => {
  assert.equal(progress({ steps: [step(true), step(false), step(false)], status: 'active' }), 33)
  assert.equal(progress({ steps: [], status: 'active' }), 0)
  assert.equal(progress({ steps: [], status: 'done' }), 100)
  const due = (targetDate: string | null, status: 'active' | 'done' = 'active') => dueLabel({ targetDate, status }, '2026-12-29')
  assert.deepEqual([due('2026-12-29'), due('2026-12-30'), due('2027-01-05'), due('2026-12-28'), due('2026-12-20'), due(null), due('2026-12-20', 'done')],
    ['Due today', 'Due tomorrow', '7 days left', '1 day late', '9 days late', '', ''])
})

test('goal form matches the server limits', () => {
  assert.equal(goalError('🌱'.repeat(120), 'd'.repeat(500), '2028-02-29', Array(20).fill('x'.repeat(200)).join('\n')), '')
  assert.deepEqual(stepLines(' One \n\n Two\n'), ['One', 'Two'])
  for (const input of [[' ', '', '', ''], ['x'.repeat(121), '', '', ''], ['a', 'x'.repeat(501), '', ''], ['a', '', '2027-02-29', ''],
    ['a', '', '31-03-2027', ''], ['a', '', '', Array(21).fill('s').join('\n')], ['a', '', '', 'x'.repeat(201)]] as Array<[string, string, string, string]>)
    assert.notEqual(goalError(...input), '', input.join('|').slice(0, 40))
})

test('pinned notes stay first in every order', () => {
  const note = (id: string, text: string, minute: number, pinned = false) =>
    ({ id, text, pinned, createdAt: `2026-12-29T10:0${minute}:00.000Z` })
  const notes = [note('c', 'C', 3), note('a', 'A', 2), note('b', 'B', 1, true)]
  const ids = (order: Parameters<typeof findNotes>[2]) => findNotes(notes, '', order).map(item => item.id).join('')
  assert.deepEqual([ids('Newest first'), ids('Oldest first'), ids('A–Z')], ['bca', 'bac', 'bac'])
})

test('0.4 answers are checked, and requests carry only what was chosen', async () => {
  let answer: unknown
  let sent: { url: string; method?: string; body: unknown } | undefined
  const api = createApi('http://localhost:3000', () => 'synthetic', async (url, init) => {
    sent = { url: String(url).split('/v1')[1], method: init?.method, body: init?.body ? JSON.parse(String(init.body)) : undefined }
    return Response.json(answer)
  })
  const bad = { code: 'INVALID_RESPONSE' }
  const goal = { id: 'g', title: 'Job', details: '', status: 'active', targetDate: null, createdAt: '2026-12-29T10:00:00.000Z', completedAt: null, steps: [step(false)] }
  answer = { items: [goal] }
  assert.deepEqual(await api.goals(), answer)
  answer = { items: [{ ...goal, status: 'paused' }] }
  await assert.rejects(api.goals(), bad)
  answer = { ...goal, targetDate: '2027-01-01' }
  await api.changeGoal('g/1', { targetDate: '2027-01-01' })
  assert.deepEqual(sent, { url: '/goals/g%2F1', method: 'PATCH', body: { targetDate: '2027-01-01' } })
  answer = { entry: { day: '2026-12-29', mood: 6, note: '', updatedAt: goal.createdAt }, support: null }
  await assert.rejects(api.saveMood('2026-12-29', 3, ''), bad)
  answer = { items: [], hasMore: false }
  await api.messages('coach', 'm1')
  assert.equal(sent?.url, '/messages?persona=coach&before=m1')
  await api.searchMessages('coach', '50% & more', true)
  assert.equal(sent?.url, '/messages/search?persona=coach&q=50%25%20%26%20more&starred=true')
  answer = { replyLength: 'short', replyLanguage: 'French', replyTone: 'direct' }
  await assert.rejects(api.settings(), bad)
})
