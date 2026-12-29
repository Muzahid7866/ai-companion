import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dayLabel, matches } from './history.ts'
import type { Message } from '../types/contract'

function item(text: string, time: Date): Message {
  return { id: text, text, role: 'user', createdAt: time.toISOString() }
}

test('search preserves order, treats punctuation literally and normalizes Unicode', () => {
  const now = new Date()
  const rows = ['Café', 'Aaj [.*] kya?', 'CAFÉ milte hain', 'नमस्ते'].map(t => item(t, now))
  assert.deepEqual(matches(rows, ' cafe\u0301 '), [rows[0], rows[2]])
  assert.deepEqual(matches(rows, '[.*]'), [rows[1]])
  assert.deepEqual(matches(rows, 'नमस्ते'), [rows[3]])
  assert.deepEqual(matches(rows, 'tomorrow'), [])
  assert.equal(matches(rows, '  '), rows)
})

test('local day boundaries group messages even across the new year', () => {
  const now = new Date(2027, 0, 1, 0, 10)
  const previous = item('first', new Date(2026, 11, 31, 23, 59))
  const next = item('next', new Date(2027, 0, 1, 0, 1))
  assert.equal(dayLabel(previous, undefined, now), 'Yesterday')
  assert.equal(dayLabel(next, previous, now), 'Today')
  assert.equal(dayLabel(item('last', now), next, now), '')
  assert.match(dayLabel(item('old', new Date(2026, 0, 1)), undefined, now), /2026/)
})
