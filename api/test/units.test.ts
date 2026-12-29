import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { loadEnv } from '../src/config/env.ts'
import { AttemptLimiter } from '../src/middleware/rateLimit.ts'
import { DailyLimit } from '../src/services/usage.ts'
import { selectAiProvider } from '../src/providers/ai/index.ts'
import { mockAiProvider } from '../src/providers/ai/mock.ts'

const DATABASE_URL = 'postgresql://user:hidden-value@127.0.0.1:5432/companion_test'

test('env applies the documented defaults', () => {
  assert.deepEqual(loadEnv({ DATABASE_URL }), {
    HOST: '127.0.0.1', PORT: 3000, DATABASE_URL, SESSION_TTL_HOURS: 24,
    LOGIN_MAX_ATTEMPTS: 5, LOGIN_WINDOW_MINUTES: 15, AI_PROVIDER: 'mock',
    SPEECH_PROVIDER: 'mock', PROVIDER_DAILY_LIMIT: 200,
  })
})

test('env names bad variables', () => {
  const bad = { DATABASE_URL: 'http://x', PORT: '', SESSION_TTL_HOURS: '25', LOGIN_MAX_ATTEMPTS: '0', AI_PROVIDER: 'paid', SPEECH_PROVIDER: 'paid', PROVIDER_DAILY_LIMIT: '0' }
  for (const [name, value] of Object.entries(bad))
    assert.throws(() => loadEnv({ DATABASE_URL, [name]: value }), new RegExp(`: ${name}$`))
  assert.throws(() => loadEnv({}), /: DATABASE_URL$/)
})

test('the server refuses to start on bad env without printing values', () => {
  const server = fileURLToPath(new URL('../src/server.ts', import.meta.url))
  const result = spawnSync(process.execPath, [server], {
    env: { ...process.env, DATABASE_URL, PORT: 'abc' }, encoding: 'utf8', timeout: 20_000,
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /PORT/)
  assert.doesNotMatch(result.stdout + result.stderr, /hidden-value/)
})

test('login attempts are allowed again after the window', () => {
  let time = 0
  const limiter = new AttemptLimiter({ maxAttempts: 2, windowMs: 100, now: () => time })
  assert.deepEqual([1, 2, 3].map(() => limiter.take('a')), [true, true, false])
  time = 100
  assert.equal(limiter.take('a'), true)
})

test('the limiter keeps a bounded number of keys', () => {
  const limiter = new AttemptLimiter({ maxAttempts: 1, windowMs: 100, maxKeys: 2, now: () => 0 })
  for (const key of ['a', 'b', 'c']) limiter.take(key)
  assert.equal(limiter.take('c'), false)
  assert.equal(limiter.take('b'), false)
  assert.equal(limiter.take('a'), true, 'the oldest key was dropped')
})

test('the AI provider is a labelled mock', async () => {
  assert.match(await mockAiProvider.reply({ persona: 'coach', history: [], text: 'Hi' }, AbortSignal.timeout(1000)), /^\[Demo\]/)
})

test('only mock AI providers are selectable', () => {
  assert.equal(selectAiProvider('mock'), mockAiProvider)
  assert.equal(selectAiProvider('mock-down').name, 'mock-down')
})

test('the daily provider limit resets at midnight UTC', () => {
  let time = Date.parse('2026-12-28T23:59:00Z')
  const limit = new DailyLimit(1, () => time)
  assert.deepEqual([limit.take('a'), limit.take('a'), limit.take('b')], [true, false, true])
  time = Date.parse('2026-12-29T00:00:00Z')
  assert.equal(limit.take('a'), true)
})
