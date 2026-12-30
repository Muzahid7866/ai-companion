import assert from 'node:assert/strict'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { after, test } from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.ts'
import { parseReply, visibleText } from '../src/lib/reply.ts'
import type { AiProvider } from '../src/providers/ai/port.ts'
import { createOpenAiProvider } from '../src/providers/ai/openai.ts'
import { mockDownAiProvider } from '../src/providers/ai/mock.ts'
import { openTestDatabase } from './database.ts'

const pool = await openTestDatabase()
after(() => pool.end())
const config = { SESSION_TTL_HOURS: 24, LOGIN_MAX_ATTEMPTS: 5, LOGIN_WINDOW_MINUTES: 15 }

let counter = 0
async function person(app: ReturnType<typeof createApp>) {
  const email = `stream${++counter}@example.test`
  return (await request(app).post('/v1/register').send({ email, password: 'fictional-pass-1' })).body.token as string
}
const post = (app: ReturnType<typeof createApp>, token: string, path: string, body: object) =>
  request(app).post(`/v1${path}`).set({ Authorization: `Bearer ${token}` }).send(body)
const get = async (app: ReturnType<typeof createApp>, token: string, path: string) =>
  (await request(app).get(`/v1${path}`).set({ Authorization: `Bearer ${token}` })).body
/** supertest does not know NDJSON, so it is read as raw text. */
async function stream(app: ReturnType<typeof createApp>, token: string, body: object) {
  const response = await post(app, token, '/chat/stream', body).buffer(true)
    .parse((res, done) => {
      let all = ''
      res.setEncoding('utf8')
      res.on('data', part => { all += part })
      res.on('end', () => done(null, all))
    })
  const lines = String(response.body).split('\n').filter(Boolean).map(line => JSON.parse(line))
  return { response, lines, text: lines.filter(l => l.type === 'text').map(l => l.text).join('') }
}
function pieces(...parts: Array<string | Error>): AiProvider {
  return {
    name: 'pieces',
    async reply(_request, _signal, onText) {
      for (const part of parts) {
        if (part instanceof Error) throw part
        onText?.(part)
      }
      return parts.join('')
    },
  }
}

test('streamed pieces never show the marker and always add up to the final text', () => {
  const answers = [
    'Hello there.\n<<remember>> Keys are in the top drawer', '  Hi 😀 dost  \n\n', 'a << b and <<rem', 'x <<<remember>> y',
    '<<remember>> only a note', 'नमस्ते 🙏🏽 kaise ho?\n<<remember>>', 'plain',
  ]
  for (const raw of answers) {
    for (const size of [1, 2, 3, 7, 100]) {
      let shown = ''
      const show = visibleText(text => {
        assert.ok(text.isWellFormed())
        shown += text
      })
      for (let i = 0; i < raw.length; i += size) show(raw.slice(i, i + size))
      const { text } = parseReply(raw)
      assert.ok(text.startsWith(shown), `${JSON.stringify(shown)} in ${JSON.stringify(text)}`)
      assert.doesNotMatch(shown, /remember/)
    }
  }
  assert.deepEqual(parseReply(answers[0]!), { text: 'Hello there.', suggestion: 'Keys are in the top drawer' })
  assert.deepEqual(parseReply('Hi <<remember>>  '), { text: 'Hi' })
  assert.deepEqual(parseReply(`Hi <<remember>> ${'x'.repeat(501)}`), { text: 'Hi' })
})

test('a streamed reply arrives in pieces and is saved once', async () => {
  const app = createApp(pool, config)
  const token = await person(app)
  const { response, lines, text } = await stream(app, token, { persona: 'coach', text: 'Hello' })
  assert.equal(response.status, 200)
  assert.match(response.get('Content-Type')!, /^application\/x-ndjson/)
  assert.ok(lines.length > 3)
  const last = lines.at(-1)
  assert.equal(last.type, 'done')
  assert.equal(last.turn.assistant.text, text)
  assert.equal('suggestion' in last.turn, false)
  assert.deepEqual((await get(app, token, '/messages?persona=coach')).items, [last.turn.user, last.turn.assistant])
  assert.equal((await get(app, token, '/usage')).chatCalls.used, 1)
})

test('a suggestion comes with chat and stream, is not saved, and stops once the note exists', async () => {
  const app = createApp(pool, config)
  const token = await person(app)
  const body = { persona: 'companion', text: 'Yaad rakhna ki chaabi upar wali drawer me hai' }
  const plain = await post(app, token, '/chat', body)
  assert.equal(plain.status, 201)
  assert.equal(plain.body.suggestion, 'chaabi upar wali drawer me hai')
  assert.doesNotMatch(plain.body.assistant.text, /remember|chaabi/)
  const live = await stream(app, token, body)
  assert.equal(live.lines.at(-1).turn.suggestion, plain.body.suggestion)
  assert.doesNotMatch(live.text, /remember|chaabi/)
  assert.deepEqual((await get(app, token, '/memories')).items, [])
  assert.doesNotMatch(JSON.stringify(await get(app, token, '/me/export')), /<<|suggestion/)
  await post(app, token, '/memories', { text: 'Chaabi upar wali drawer me hai.' })
  assert.equal('suggestion' in (await post(app, token, '/chat', body)).body, false)
  const other = await person(app)
  assert.ok((await post(app, other, '/chat', body)).body.suggestion, "another user's notes do not matter")
})

test('a failure before any text is an ordinary error, and after it a last line', async () => {
  const down = createApp(pool, config, { ai: mockDownAiProvider })
  const token = await person(down)
  const body = { persona: 'coach', text: 'Hello' }
  const early = await post(down, token, '/chat/stream', body)
  assert.equal(early.status, 503)
  assert.equal(early.body.error.code, 'PROVIDER_DOWN')

  const cut = createApp(pool, config, { ai: pieces('Half a ', 'reply ', new Error('gone')) })
  const { response, lines } = await stream(cut, token, body)
  assert.equal(response.status, 200)
  assert.deepEqual(Object.keys(lines.at(-1)), ['type', 'error'])
  assert.equal(lines.at(-1).error.code, 'PROVIDER_DOWN')
  assert.deepEqual((await get(cut, token, '/messages?persona=coach')).items, [])
  assert.equal((await get(cut, token, '/usage')).chatCalls.used, 0, 'the call is given back')

  const onlyMarker = createApp(pool, config, { ai: pieces('<<remember>> a fact') })
  assert.equal((await post(onlyMarker, token, '/chat/stream', body)).status, 503)
})

test('a stream that outlives the deadline ends with an error and saves nothing', async () => {
  const slow: AiProvider = {
    name: 'slow',
    reply: async (_request, _signal, onText) => {
      onText?.('Wait')
      await new Promise(resolve => setTimeout(resolve, 200))
      onText?.(' too late')
      return 'Wait too late'
    },
  }
  const app = createApp(pool, config, { ai: slow, providerTimeoutMs: 60 })
  const token = await person(app)
  const { lines, text } = await stream(app, token, { persona: 'coach', text: 'Hello' })
  assert.equal(text, 'Wait')
  assert.equal(lines.at(-1).error.code, 'PROVIDER_DOWN')
  await new Promise(resolve => setTimeout(resolve, 200))
  assert.deepEqual((await get(app, token, '/messages?persona=coach')).items, [])
})

test('session, input, limits, ownership and the crisis reply work as in POST /chat', async () => {
  const app = createApp(pool, config, { limits: { chatCalls: 1, voiceSeconds: 1 } })
  const [me, other] = [await person(app), await person(app)]
  assert.equal((await post(app, 'nope', '/chat/stream', { persona: 'coach', text: 'Hi' })).status, 401)
  assert.equal((await post(app, me, '/chat/stream', { persona: 'coach', text: 'Hi', ownerId: 'x' })).status, 400)
  const note = (await post(app, other, '/memories', { text: 'Private' })).body
  assert.equal((await post(app, me, '/chat/stream', { persona: 'coach', text: 'Hi', memoryId: note.id })).status, 404)
  assert.equal((await stream(app, me, { persona: 'coach', text: 'Hi' })).lines.at(-1).type, 'done')
  assert.equal((await post(app, me, '/chat/stream', { persona: 'coach', text: 'Hi' })).status, 429)
  const { lines } = await stream(app, me, { persona: 'coach', text: 'I want to die' })
  assert.equal(lines.length, 1)
  assert.match(lines[0].turn.assistant.text, /14416/)
  assert.equal('suggestion' in lines[0].turn, false)
})

test('the turn is still saved when the app disconnects', async () => {
  const app = createApp(pool, config)
  const token = await person(app)
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const gone = new AbortController()
    const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/v1/chat/stream`, {
      method: 'POST', signal: gone.signal,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ persona: 'coach', text: 'Hello' }),
    })
    await response.body!.getReader().read()
    gone.abort()
    await new Promise(resolve => setTimeout(resolve, 900))
    assert.equal((await get(app, token, '/messages?persona=coach')).items.length, 2)
  } finally { server.close() }
})

test('OpenAI events are read across broken chunks, and a cut stream fails', async () => {
  const settings = { replyLength: 'short', replyLanguage: 'auto', replyTone: 'balanced' } as const
  const ask = async (events: object[], size: number) => {
    const bytes = new TextEncoder().encode(events.map(e => `event: x\ndata: ${JSON.stringify(e)}\n\n`).join(''))
    let sent: Record<string, unknown> = {}
    const provider = createOpenAiProvider({
      apiKey: 'fake', model: 'm',
      fetch: (async (_url, init) => {
        sent = JSON.parse(String(init!.body))
        return new Response(new ReadableStream({
          start(controller) {
            for (let i = 0; i < bytes.length; i += size) controller.enqueue(bytes.slice(i, i + size))
            controller.close()
          },
        }))
      }) as typeof fetch,
    })
    const seen: string[] = []
    const reply = await provider.reply({ persona: 'coach', history: [], text: 'Hi', settings }, new AbortController().signal, p => seen.push(p))
    return { reply, seen, sent }
  }
  const delta = (text: string) => ({ type: 'response.output_text.delta', delta: text })
  for (const size of [1, 5, 4096]) {
    const { reply, seen, sent } = await ask([{ type: 'response.created' }, delta('नमस्ते '), delta('dost 😀'), { type: 'response.completed' }], size)
    assert.equal(reply, 'नमस्ते dost 😀')
    assert.deepEqual(seen, ['नमस्ते ', 'dost 😀'])
    assert.equal(sent.stream, true)
    assert.equal(sent.store, false)
  }
  await assert.rejects(ask([delta('Half')], 9), /ended early/)
  await assert.rejects(ask([delta('Half'), { type: 'response.failed', response: { error: { message: 'Secret' } } }], 9),
    (error: Error) => !/Secret/.test(error.message))
})
