import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.ts'
import { openTestDatabase } from './database.ts'

// Week 6 demo (docs/plan.md, Client-Scope.txt): the whole pilot flow against the real backend,
// ending with account deletion and a check that no dependent rows are left.

const pool = await openTestDatabase()
after(() => pool.end())

const config = { SESSION_TTL_HOURS: 24, LOGIN_MAX_ATTEMPTS: 5, LOGIN_WINDOW_MINUTES: 15 }

function m4a(seconds: number): Buffer {
  const box = (type: string, body: Buffer) => {
    const header = Buffer.alloc(8)
    header.writeUInt32BE(8 + body.length)
    header.write(type, 4, 'latin1')
    return Buffer.concat([header, body])
  }
  const mvhd = Buffer.alloc(100)
  mvhd.writeUInt32BE(1000, 12)
  mvhd.writeUInt32BE(seconds * 1000, 16)
  return Buffer.concat([box('ftyp', Buffer.from('M4A \0\0\0\0', 'latin1')), box('moov', box('mvhd', mvhd))])
}

test('the full pilot demo, then account deletion leaves nothing behind', async () => {
  let app = createApp(pool, config)
  const email = 'pilot.tester@example.test'
  const password = 'fictional-pilot-pass'

  const { token } = (await request(app).post('/v1/register').send({ email, password })).body
  const auth = { Authorization: `Bearer ${token}` }

  // Choose Companion and chat in Hinglish.
  const turn = await request(app).post('/v1/chat').set(auth).send({ persona: 'companion', text: 'Hi! Aaj ka din thoda busy tha' })
  assert.equal(turn.status, 201)

  // Switch to Career Coach and send a short voice message.
  const spoken = await request(app).post('/v1/voice').set(auth).field('persona', 'coach')
    .attach('audio', m4a(8), { filename: 'voice.m4a', contentType: 'audio/mp4' })
  assert.equal(spoken.status, 201)
  assert.ok(spoken.body.audioBase64.length > 0)

  // Save a note, reopen the app, find it, use it, delete it.
  const note = (await request(app).post('/v1/memories').set(auth).send({ text: 'Keys in the top drawer' })).body
  app = createApp(pool, config)
  assert.deepEqual((await request(app).get('/v1/memories?q=keys').set(auth)).body.items, [note])
  assert.equal((await request(app).post('/v1/chat').set(auth).send({ persona: 'companion', text: 'Keys?', memoryId: note.id })).status, 201)
  assert.equal((await request(app).delete(`/v1/memories/${note.id}`).set(auth)).status, 204)
  assert.deepEqual((await request(app).get('/v1/memories?q=keys').set(auth)).body.items, [])

  // Both transcripts were kept apart and survive the restart.
  assert.equal((await request(app).get('/v1/messages?persona=companion').set(auth)).body.items.length, 4)
  assert.equal((await request(app).get('/v1/messages?persona=coach').set(auth)).body.items.length, 2)

  // Delete the account and check every dependent table.
  const { id } = (await pool.query('SELECT id FROM users WHERE email = $1', [email])).rows[0]
  await request(app).post('/v1/memories').set(auth).send({ text: 'One more note' })
  const second = (await request(app).post('/v1/login').send({ email, password })).body.token
  assert.equal((await request(app).delete('/v1/me').set(auth).send({ password })).status, 204)
  const left = (await pool.query(
    `SELECT (SELECT count(*)::int FROM users WHERE id = $1) AS users,
            (SELECT count(*)::int FROM sessions WHERE owner_id = $1) AS sessions,
            (SELECT count(*)::int FROM messages WHERE owner_id = $1) AS messages,
            (SELECT count(*)::int FROM memories WHERE owner_id = $1) AS memories,
            (SELECT count(*)::int FROM usage_daily WHERE owner_id = $1) AS usage`, [id])).rows[0]
  assert.deepEqual(left, { users: 0, sessions: 0, messages: 0, memories: 0, usage: 0 })
  assert.equal((await request(app).get('/v1/memories').set({ Authorization: `Bearer ${second}` })).status, 401,
    'every session of the deleted account stops working')
  assert.equal((await request(app).post('/v1/login').send({ email, password })).status, 401)
})
