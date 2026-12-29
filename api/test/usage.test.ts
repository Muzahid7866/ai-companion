import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { deleteAllExpiredSessions } from '../src/db/sessions.ts'
import { refundUsage, takeUsage } from '../src/db/usage.ts'
import { openTestDatabase } from './database.ts'

const pool = await openTestDatabase()
after(() => pool.end())

const user = async (name: string): Promise<string> =>
  (await pool.query('INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id', [`${name}@example.test`, 'x'])).rows[0].id
const used = async (id: string) =>
  (await pool.query('SELECT chat_calls, voice_seconds FROM usage_daily WHERE owner_id = $1', [id])).rows

test('parallel requests cannot pass the daily call limit', async () => {
  const id = await user('parallel')
  const days = await Promise.all(Array.from({ length: 20 }, () => takeUsage(pool, id, 0, { chatCalls: 5, voiceSeconds: 10 })))
  assert.equal(days.filter(day => day !== undefined).length, 5)
  assert.deepEqual(await used(id), [{ chat_calls: 5, voice_seconds: 0 }])
})

test('voice seconds have their own limit, and text still works after it', async () => {
  const id = await user('voice')
  const limits = { chatCalls: 100, voiceSeconds: 50 }
  assert.ok(await takeUsage(pool, id, 30, limits))
  assert.equal(await takeUsage(pool, id, 21, limits), undefined)
  assert.ok(await takeUsage(pool, id, 20, limits))
  assert.ok(await takeUsage(pool, id, 0, limits))
  assert.equal(await takeUsage(pool, await user('first'), 51, limits), undefined, 'the first note of the day is checked too')
})

test('a refund returns the call, and a new day starts at zero', async () => {
  const id = await user('refund')
  const limits = { chatCalls: 1, voiceSeconds: 30 }
  const day = await takeUsage(pool, id, 30, limits)
  assert.equal(day, new Date().toISOString().slice(0, 10))
  assert.equal(await takeUsage(pool, id, 0, limits), undefined)
  await refundUsage(pool, id, day!, 30)
  assert.deepEqual(await used(id), [{ chat_calls: 0, voice_seconds: 0 }])
  assert.ok(await takeUsage(pool, id, 30, limits))
  await pool.query('UPDATE usage_daily SET day = day - 1 WHERE owner_id = $1', [id])
  assert.ok(await takeUsage(pool, id, 30, limits))
})

test('cleanup removes only expired sessions', async () => {
  const id = await user('sessions')
  await pool.query(`INSERT INTO sessions (token_digest, owner_id, expires_at)
    VALUES ('old', $1, now() - interval '1 second'), ('new', $1, now() + interval '1 hour')`, [id])
  await deleteAllExpiredSessions(pool)
  const { rows } = await pool.query(`SELECT convert_from(token_digest, 'UTF8') AS name FROM sessions WHERE owner_id = $1`, [id])
  assert.deepEqual(rows, [{ name: 'new' }])
})
