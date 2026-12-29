import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createOpenAiProvider } from '../src/providers/ai/openai.ts'
import { personaPrompt } from '../src/providers/ai/prompts.ts'

// No network and no key: these check the request we build and how we read documented answers.
function fake(status: number, body: unknown) {
  const calls: Array<{ url: string; init: RequestInit }> = []
  const send = (async (url, init) => {
    calls.push({ url: String(url), init: init! })
    return Response.json(body, { status })
  }) as typeof fetch
  return { calls, provider: createOpenAiProvider({ apiKey: 'fake-key', model: 'test-model', fetch: send }) }
}
const message = (...content: object[]) => ({ type: 'message', role: 'assistant', content })
const signal = new AbortController().signal
const settings = { replyLength: 'short', replyLanguage: 'auto', replyTone: 'balanced' } as const

test('the request carries the persona, history and note, and is not stored', async () => {
  const { calls, provider } = fake(200, {
    output: [{ type: 'reasoning', summary: [] }, message({ type: 'output_text', text: ' Top drawer ', annotations: [] })],
  })
  const reply = await provider.reply({
    persona: 'coach', text: 'Kahan hain?', note: 'Keys in the top drawer', goal: 'Get a job (active)\n- [to do] Fix resume', settings,
    history: [{ role: 'user', text: 'Hi' }, { role: 'assistant', text: 'Hello' }],
  }, signal)
  assert.equal(reply, 'Top drawer')
  const { url, init } = calls[0]!
  assert.equal(url, 'https://api.openai.com/v1/responses')
  assert.equal(init.signal, signal)
  assert.equal(new Headers(init.headers).get('authorization'), 'Bearer fake-key')
  const body = JSON.parse(String(init.body))
  assert.equal(body.model, 'test-model')
  assert.equal(body.store, false)
  assert.match(body.instructions, /Career Coach/)
  assert.match(body.instructions, /14416/)
  assert.deepEqual(body.input, [
    { role: 'user', content: 'Hi' }, { role: 'assistant', content: 'Hello' },
    { role: 'user', content: 'Saved note I attached: "Keys in the top drawer"\n\nGoal I attached:\nGet a job (active)\n- [to do] Fix resume\n\nKahan hain?' },
  ])
})

test('a refusal is shown as the reply and no text gives an empty reply', async () => {
  const ask = (output: object[]) => fake(200, { output }).provider.reply({ persona: 'companion', history: [], text: 'Hi', settings }, signal)
  assert.equal(await ask([message({ type: 'refusal', refusal: 'I cannot help with that.' })]), 'I cannot help with that.')
  assert.equal(await ask([{ type: 'reasoning', summary: [] }]), '')
})

test('a failed call reports the status without the response body', async () => {
  const { provider } = fake(429, { error: { message: 'Secret words' } })
  await assert.rejects(provider.reply({ persona: 'companion', history: [], text: 'Secret words', settings }, signal), (error: Error & { code?: string }) => {
    assert.equal(error.code, 'HTTP_429')
    assert.doesNotMatch(error.message, /Secret/)
    return true
  })
})

test('reply settings change the instructions, and the safety rules stay last', () => {
  const prompt = personaPrompt('companion', { replyLength: 'long', replyLanguage: 'Hindi', replyTone: 'direct' })
  assert.match(prompt, /twelve sentences[^]*Devanagari[^]*Be direct[^]*You are an AI[^]*14416/)
  assert.match(personaPrompt('coach', settings), /two to four sentences[^]*language and script the user writes in/)
})
