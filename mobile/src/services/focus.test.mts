import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clockText, freshFocus, timeLeft, toggleFocus } from './focus.ts'

test('focus preserves exact time through pauses, background delays and restart', () => {
  const running = toggleFocus(freshFocus(5), 1000)
  assert.equal(clockText(timeLeft(running, 1001)), '05:00')
  const paused = toggleFocus(running, 2501)
  assert.equal(timeLeft(paused, 600000), 298499)
  const resumed = toggleFocus(paused, 600000)
  assert.equal(clockText(timeLeft(resumed, 898498)), '00:01')
  assert.equal(timeLeft(resumed, 999999), 0)
  assert.equal(timeLeft(toggleFocus(resumed, 999999), 999999), 300000)
})

test('a clock adjustment cannot exceed the selected session length', () => {
  const timer = toggleFocus(freshFocus(25), 100000)
  assert.equal(clockText(timeLeft(timer, 0)), '25:00')
})
