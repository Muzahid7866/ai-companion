import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadEnv } from '../src/config/env.ts'
import { selectSpeechProvider } from '../src/providers/speech/index.ts'
import { mockSpeechProvider } from '../src/providers/speech/mock.ts'
import { createSarvamProvider, MAX_SPOKEN_CHARACTERS } from '../src/providers/speech/sarvam.ts'

// No network and no key: these check the requests we build and how we read documented answers.
function fake(status: number, body: unknown, speaker?: string) {
  const calls: Array<{ url: string; init: RequestInit }> = []
  const send = (async (url, init) => {
    calls.push({ url: String(url), init: init! })
    return Response.json(body, { status })
  }) as typeof fetch
  return { calls, provider: createSarvamProvider({ apiKey: 'fake-key', speaker, fetch: send }) }
}
const signal = new AbortController().signal

test('a recording is sent as M4A and the Latin-script transcript is returned', async () => {
  const { calls, provider } = fake(200, { request_id: 'r', transcript: 'Meri keys kahan hain?', language_code: 'hi-IN' })
  const audio = Buffer.from('fake m4a bytes')
  assert.equal(await provider.transcribe(audio, signal), 'Meri keys kahan hain?')
  const { url, init } = calls[0]!
  assert.equal(url, 'https://api.sarvam.ai/speech-to-text')
  assert.equal(init.signal, signal)
  assert.equal(new Headers(init.headers).get('api-subscription-key'), 'fake-key')
  const form = init.body as FormData
  assert.deepEqual([form.get('model'), form.get('mode'), form.get('language_code')], ['saaras:v4', 'translit', 'unknown'])
  const file = form.get('file') as File
  assert.deepEqual([file.name, file.type], ['voice.m4a', 'audio/mp4'])
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), audio)
})

test('a reply is spoken as MP3, cut at a word when it is too long', async () => {
  const { calls, provider } = fake(200, { audios: [Buffer.from('mp3-a').toString('base64'), Buffer.from('mp3-b').toString('base64')] }, 'some_voice')
  assert.equal((await provider.synthesize('Top drawer dekho', signal)).toString(), 'mp3-amp3-b')
  assert.equal(calls[0]!.url, 'https://api.sarvam.ai/text-to-speech')
  assert.deepEqual(JSON.parse(String(calls[0]!.init.body)), {
    text: 'Top drawer dekho', model: 'bulbul:v4-flash', language_code: 'hi-IN', output_audio_codec: 'mp3', speaker: 'some_voice',
  })
  await provider.synthesize('word '.repeat(1000), signal)
  const { text } = JSON.parse(String(calls[1]!.init.body))
  assert.ok(text.length <= MAX_SPOKEN_CHARACTERS && text.endsWith('word'))
})

test('failures report the status without the response body', async () => {
  const { provider } = fake(402, { error: { message: 'Secret words' } })
  for (const call of [() => provider.transcribe(Buffer.from('x'), signal), () => provider.synthesize('Secret words', signal)])
    await assert.rejects(call, (error: Error & { code?: string }) => {
      assert.equal(error.code, 'HTTP_402')
      assert.doesNotMatch(error.message, /Secret/)
      return true
    })
})

test('paid speech runs only when it is named and has a key', () => {
  const DATABASE_URL = 'postgresql://user:x@127.0.0.1:5432/companion_test'
  assert.equal(selectSpeechProvider(loadEnv({ DATABASE_URL, SARVAM_API_KEY: 'fake-key' })), mockSpeechProvider)
  assert.equal(selectSpeechProvider(loadEnv({ DATABASE_URL, SARVAM_API_KEY: 'fake-key', SPEECH_PROVIDER: 'sarvam' })).name, 'sarvam')
  assert.throws(() => loadEnv({ DATABASE_URL, SPEECH_PROVIDER: 'sarvam', SARVAM_API_KEY: '' }), /: SARVAM_API_KEY$/)
})
