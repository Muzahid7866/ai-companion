import { z } from 'zod'
import { requireOk } from '../http.ts'
import type { SpeechProvider } from './port.ts'

type Options = { apiKey: string; speaker?: string | undefined; fetch?: typeof fetch }

const BASE_URL = 'https://api.sarvam.ai'
/** Longest text one text-to-speech call accepts. */
export const MAX_SPOKEN_CHARACTERS = 2500

const transcriptSchema = z.object({ transcript: z.string() })
const audioSchema = z.object({ audios: z.array(z.string()) })

/** Cuts at a space, so a long reply does not end in the middle of a word. */
function spokenPart(text: string): string {
  if (text.length <= MAX_SPOKEN_CHARACTERS) return text
  const cut = text.slice(0, MAX_SPOKEN_CHARACTERS)
  const space = cut.lastIndexOf(' ')
  return space > 0 ? cut.slice(0, space) : cut
}

/** PAID: billed per second heard and per character spoken. Runs only when SPEECH_PROVIDER=sarvam. */
export function createSarvamProvider({ apiKey, speaker, fetch: send = fetch }: Options): SpeechProvider {
  const auth = { 'api-subscription-key': apiKey }
  return {
    name: 'sarvam',

    async transcribe(audio, signal) {
      const form = new FormData()
      form.append('file', new Blob([new Uint8Array(audio)], { type: 'audio/mp4' }), 'voice.m4a')
      form.append('model', 'saaras:v4')
      form.append('mode', 'translit') // Hindi in Latin letters, the way users type Hinglish
      form.append('language_code', 'unknown') // detect it
      const response = await requireOk('Sarvam', await send(`${BASE_URL}/speech-to-text`, {
        method: 'POST', signal, headers: auth, body: form,
      }))
      return transcriptSchema.parse(await response.json()).transcript
    },

    async synthesize(text, signal) {
      const response = await requireOk('Sarvam', await send(`${BASE_URL}/text-to-speech`, {
        method: 'POST', signal, headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: spokenPart(text), model: 'bulbul:v4-flash', language_code: 'hi-IN', output_audio_codec: 'mp3',
          ...(speaker === undefined ? {} : { speaker }),
        }),
      }))
      const { audios } = audioSchema.parse(await response.json())
      return Buffer.concat(audios.map(audio => Buffer.from(audio, 'base64')))
    },
  }
}
