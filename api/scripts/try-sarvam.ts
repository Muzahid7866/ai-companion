// PAID, a few paise: speaks one fictional sentence, saves the MP3, then transcribes it back.
// Run from api/: npm run try:sarvam
import { writeFile } from 'node:fs/promises'
import { createSarvamProvider } from '../src/providers/speech/sarvam.ts'

const { SARVAM_API_KEY: apiKey, SARVAM_SPEAKER } = process.env
if (!apiKey) throw new Error('Set SARVAM_API_KEY in api/.env')
const sarvam = createSarvamProvider({ apiKey, speaker: SARVAM_SPEAKER || undefined })

const text = 'Namaste! Aaj ka din kaisa raha? Aapki keys top drawer mein hain.'
let started = Date.now()
const mp3 = await sarvam.synthesize(text, AbortSignal.timeout(15_000))
await writeFile('sarvam-test.mp3', mp3)
console.log(`Spoken in ${Date.now() - started} ms: ${mp3.length} bytes saved to sarvam-test.mp3`)

started = Date.now()
const heard = await sarvam.transcribe(mp3, AbortSignal.timeout(15_000))
console.log(`Heard in ${Date.now() - started} ms: ${heard}`)
