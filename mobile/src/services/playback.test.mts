import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clockText, playbackPosition } from './playback.ts'

test('player handles missing duration, short clips and offsets at either edge', () => {
  assert.deepEqual(playbackPosition(5, NaN), { elapsed: 0, total: 0, percent: 0, back: 0, forward: 0 })
  assert.deepEqual(playbackPosition(1.5, 3), { elapsed: 1.5, total: 3, percent: 50, back: 0, forward: 3 })
  assert.equal(playbackPosition(-1, 30).back, 0)
  assert.equal(playbackPosition(32, 30).percent, 100)
  assert.equal(playbackPosition(12, 30).forward, 17)
  assert.equal(clockText(64.9), '1:04')
  assert.equal(clockText(Infinity), '0:00')
})
