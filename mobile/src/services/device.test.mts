import test from 'node:test'
import assert from 'node:assert/strict'
import { grace, shouldLock } from './lock.ts'
import { reminderTimes, scheduledTime } from './reminder.ts'

test('the app locks only when it is on and was away long enough', () => {
  const left = 1_000_000
  assert.equal(shouldLock(false, left, left + grace * 10), false)
  assert.equal(shouldLock(true, null, left), false)
  assert.equal(shouldLock(true, left, left + grace - 1), false)
  assert.equal(shouldLock(true, left, left + grace), true)
})

test('moving the clock back does not keep the app open', () => {
  assert.equal(shouldLock(true, 1_000_000, 999_999), true)
})

test('the reminder time is read back from the phone schedule', () => {
  for (const { value } of reminderTimes) {
    assert.equal(scheduledTime({ type: 'daily', hour: Number(value), minute: 0 }), value)
  }
  for (const other of [undefined, null, 'daily', { type: 'daily', hour: 3 }, { type: 'date', hour: 8 }]) {
    assert.equal(scheduledTime(other), null)
  }
})
