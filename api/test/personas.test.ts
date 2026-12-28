import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.ts'
import type { AiProvider, ReplyRequest } from '../src/providers/ai/port.ts'
import { openTestDatabase } from './database.ts'

// Week 4 demo (docs/plan.md): switch coaching style, confirm separate transcripts
// and explicit shared note selection. The personas' wording waits on the client (question 5).

const pool = await openTestDatabase()
after(() => pool.end())

const calls: ReplyRequest[] = []
const provider: AiProvider = { name: 'spy', reply: async request => { calls.push(request); return `Reply as ${request.persona}` } }
const app = createApp(pool, { SESSION_TTL_HOURS: 24, LOGIN_MAX_ATTEMPTS: 5, LOGIN_WINDOW_MINUTES: 15 }, { ai: provider })

const { token } = (await request(app).post('/v1/register').send({ email: 'personas@example.test', password: 'fictional-pass-1' })).body
const auth = { Authorization: `Bearer ${token}` }
const chat = (persona: string, text: string, memoryId?: string) =>
  request(app).post('/v1/chat').set(auth).send({ persona, text, ...(memoryId ? { memoryId } : {}) })
const transcript = async (persona: string) =>
  (await request(app).get(`/v1/messages?persona=${persona}`).set(auth)).body.items.map((m: { text: string }) => m.text)

test('switching persona switches the style and keeps transcripts apart', async () => {
  await chat('companion', 'Aaj thoda thak gaya hoon')
  await chat('coach', 'Interview kal hai')
  await chat('companion', 'Thanks yaar')
  assert.deepEqual(await transcript('companion'),
    ['Aaj thoda thak gaya hoon', 'Reply as companion', 'Thanks yaar', 'Reply as companion'])
  assert.deepEqual(await transcript('coach'), ['Interview kal hai', 'Reply as coach'])
  assert.deepEqual(calls.map(call => call.persona), ['companion', 'coach', 'companion'])
  assert.ok(calls[2]!.history.every(message => !message.text.includes('Interview')),
    'the companion never sees the coach transcript')
})

test('both personas share the saved notes, but only an explicitly selected note reaches the model', async () => {
  const { id } = (await request(app).post('/v1/memories').set(auth).send({ text: 'Keys in the top drawer' })).body
  calls.length = 0
  await chat('coach', 'Kuch yaad dilao')
  await chat('coach', 'Keys?', id)
  await chat('companion', 'Keys?', id)
  assert.deepEqual(calls.map(call => call.note), [undefined, 'Keys in the top drawer', 'Keys in the top drawer'])
  const notes = (await request(app).get('/v1/memories').set(auth)).body.items
  assert.equal(notes.length, 1, 'one shared list for both personas')
})

test('clearing one persona leaves the other and the notes', async () => {
  assert.equal((await request(app).delete('/v1/messages?persona=coach').set(auth)).status, 204)
  assert.deepEqual(await transcript('coach'), [])
  assert.ok((await transcript('companion')).length > 0)
  assert.equal((await request(app).get('/v1/memories').set(auth)).body.items.length, 1)
})
