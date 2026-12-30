import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dayLabel, findNotes, matches, preview } from './history.ts'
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

test('note sorting works with search and never changes the original order', () => {
  const notes = [item('Zulu keys', new Date(3)), item('Desk', new Date(2)), item('alpha keys', new Date(1))]
  const texts = (items: { text: string }[]) => items.map(n => n.text)
  assert.deepEqual(texts(findNotes(notes, '', 'Oldest first')), ['alpha keys', 'Desk', 'Zulu keys'])
  assert.deepEqual(texts(findNotes(notes, 'KEYS', 'A–Z')), ['alpha keys', 'Zulu keys'])
  assert.deepEqual(texts(findNotes(notes, '', 'Newest first')), ['Zulu keys', 'Desk', 'alpha keys'])
  assert.deepEqual(findNotes(notes, 'missing', 'A–Z'), [])
})

test('Home hides both drafts and saved text while previews are disabled', () => {
  for (const draft of ['', 'unfinished']) {
    assert.equal(preview(false, draft, 'private note', 'fallback'), 'Preview hidden')
  }
  assert.equal(preview(true, 'idea', 'saved', 'fallback'), 'Draft · idea')
  assert.equal(preview(true, '', 'saved', 'fallback'), 'saved')
  assert.equal(preview(true, '', undefined, 'fallback'), 'fallback')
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
