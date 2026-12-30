import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { ApiError, createApi } from './api.ts'
import { fixture } from '../../fixture/auth.mts'

const createdAt = new Date().toISOString()
const turn = {
  user: { id: 'u', role: 'user', text: 'Hi', createdAt },
  assistant: { id: 'a', role: 'assistant', text: 'नमस्ते 😀 dost', createdAt },
}
const lines = (...values: object[]) => values.map(value => JSON.stringify(value) + '\n').join('')

/** Answers /chat/stream with the text cut into chunks of the given size. */
function client(text: string, size: number) {
  const bytes = new TextEncoder().encode(text)
  return createApi('http://localhost:3000', () => 'test', async url => {
    assert.equal(url, 'http://localhost:3000/v1/chat/stream')
    return new Response(new ReadableStream({
      start(controller) {
        for (let i = 0; i < bytes.length; i += size) controller.enqueue(bytes.slice(i, i + size))
        controller.close()
      },
    }))
  })
}
const failed = (status: number) => (e: unknown) => e instanceof ApiError && e.status === status

test('a reply is read piece by piece, whatever the chunk size', async () => {
  const body = lines({ type: 'text', text: 'नमस्ते 😀 ' }, { type: 'text', text: 'dost' }, { type: 'done', turn: { ...turn, suggestion: 'A fact' } })
  for (const size of [1, 4, 9999]) {
    const pieces: string[] = []
    const result = await client(body, size).chat('coach', 'Hi', undefined, undefined, text => pieces.push(text))
    assert.deepEqual(pieces, ['नमस्ते 😀 ', 'dost'])
    assert.deepEqual(result, { ...turn, suggestion: 'A fact' })
  }
})

test('an error line keeps its meaning, and a cut-off or damaged answer is never a success', async () => {
  const half = { type: 'text', text: 'Half' }
  const ask = (text: string) => client(text, 7).chat('coach', 'Hi', undefined, undefined, () => {})
  await assert.rejects(ask(lines(half, { type: 'error', error: { code: 'PROVIDER_DOWN', message: 'x' } })), failed(503))
  await assert.rejects(ask(lines(half, { type: 'error', error: { code: 'INTERNAL', message: 'x' } })), failed(500))
  await assert.rejects(ask(lines(half)), failed(502))
  await assert.rejects(ask(lines(half) + '{"type":"do'), failed(502))
  await assert.rejects(ask(lines(half, { type: 'done', turn: { user: turn.user } })), failed(502))
  await assert.rejects(ask('<html>'), failed(502))
})

test('a stalled stream times out and later pieces are ignored', async () => {
  const seen: string[] = []
  let push = (_text: string) => {}
  const api = createApi('http://localhost:3000', () => 'test', async () => new Response(new ReadableStream({
    start(controller) { push = text => controller.enqueue(new TextEncoder().encode(lines({ type: 'text', text }))) },
  })), 40)
  const sending = api.chat('coach', 'Hi', undefined, undefined, text => seen.push(text))
  setTimeout(() => push('early'), 5)
  await assert.rejects(sending, failed(408))
  push('late')
  await new Promise(resolve => setTimeout(resolve, 10))
  assert.deepEqual(seen, ['early'])
})

test('an older server without streaming still answers, but a missing note is not sent twice', async () => {
  const routes: string[] = []
  const api = createApi('http://localhost:3000', () => 'test', async url => {
    routes.push(String(url).split('/v1')[1])
    return String(url).endsWith('/stream') ? Response.json({ error: { code: 'NOT_FOUND', message: 'x' } }, { status: 404 })
      : Response.json(turn, { status: 201 })
  })
  assert.deepEqual(await api.chat('coach', 'Hi', undefined, undefined, () => {}), turn)
  assert.deepEqual(routes, ['/chat/stream', '/chat'])
  await assert.rejects(api.chat('coach', 'Hi', 'note', undefined, () => {}), failed(404))
  assert.equal(routes.length, 3)
})

test('the demo server streams and offers a note until it is saved', async t => {
  const server = fixture().listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.close() })
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const url = 'http://127.0.0.1:' + address.port
  const { token } = await createApi(url, () => undefined).register('stream@example.test', 'SyntheticOnly123')
  const api = createApi(url, () => token)
  let shown = ''
  const ask = () => api.chat('companion', 'Yaad rakhna ki chaabi drawer me hai', undefined, undefined, text => { shown += text })
  const first = await ask()
  assert.equal(shown, first.assistant.text)
  assert.equal(first.suggestion, 'chaabi drawer me hai')
  assert.deepEqual((await api.notes()).items, [])
  await api.addNote(first.suggestion!)
  assert.equal((await ask()).suggestion, undefined)
  assert.equal((await api.messages('companion')).items.length, 4)
  await assert.rejects(api.chat('coach', '/outage', undefined, undefined, () => {}), failed(503))
})
