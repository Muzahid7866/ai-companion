import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApi } from './api.ts'
import { duration, habitError, headline, reviewRows, weekActivity } from './habits.ts'

const zero = { moodAverage: null, checkIns: 0, habitsDone: 0, focusMinutes: 0, goalsDone: 0, notesSaved: 0, messagesSent: 0 }
const review = (current: object, previous: object = {}) =>
  ({ from: '2026-12-24', to: '2026-12-30', current: { ...zero, ...current }, previous: { ...zero, ...previous } })

test('habit titles, durations and the review wording', () => {
  assert.equal(habitError('🌱'.repeat(60)), '')
  assert.notEqual(habitError(' '), '')
  assert.notEqual(habitError('x'.repeat(61)), '')
  assert.deepEqual([0, 45, 60, 85].map(duration), ['0 min', '45 min', '1 h', '1 h 25 min'])
  assert.match(headline(review({ goalsDone: 1, habitsDone: 9 })), /finished a goal/)
  assert.match(headline(review({ habitsDone: 2 }, { habitsDone: 1 })), /More habits/)
  assert.match(headline(review({ habitsDone: 1 }, { habitsDone: 5 })), /kept showing up/)
  assert.match(headline(review({})), /fresh start/)
  assert.deepEqual(reviewRows(review({ moodAverage: 4.3 }))[0], ['Average mood', 4.3, '–'])
})

test('0.6 answers are checked', async () => {
  let answer: unknown
  const api = createApi('http://localhost:3000', () => 'synthetic', async () => Response.json(answer))
  const habit = { id: 'h', title: 'Walk', icon: 'walk', createdAt: '2026-12-30T10:00:00.000Z', streak: 1, best: 2, total: 3, week: Array(7).fill(true) }
  answer = { items: [habit] }
  assert.deepEqual(await api.habits('2026-12-30'), answer)
  for (const change of [{ icon: 'bomb' }, { week: [true] }, { week: Array(7).fill(1) }, { streak: -1 }, { best: undefined }]) {
    answer = { items: [{ ...habit, ...change }] }
    await assert.rejects(api.habits('2026-12-30'), { code: 'INVALID_RESPONSE' })
  }
  answer = review({ focusMinutes: 25 })
  assert.deepEqual(await api.review('2026-12-30', 330), answer)
  answer = review({ moodAverage: 9 })
  await assert.rejects(api.review('2026-12-30', 330), { code: 'INVALID_RESPONSE' })
})

test('daily activity aligns habit ticks with focus minutes, including empty days', () => {
  const focus = [15, 0, 0, 0, 0, 0, 85]
  const habits = [
    { week: [true, false, false, false, false, false, true] },
    { week: [false, true, false, false, false, false, true] },
  ]
  const week = weekActivity(habits, focus)
  assert.deepEqual(week.map(day => day.completed), [1, 1, 0, 0, 0, 0, 2])
  assert.deepEqual(week[6], { minutes: 85, completed: 2 })
  assert.deepEqual(weekActivity([], focus)[0], { minutes: 15, completed: 0 })
})
