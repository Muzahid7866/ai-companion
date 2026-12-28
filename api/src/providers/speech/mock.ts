import { readFile } from 'node:fs/promises'
import type { SpeechProvider } from './port.ts'

let demoReply: Promise<Buffer> | undefined

/** A fixed transcript marked [Demo] and one sample MP3 for every reply. Makes no network calls. */
export const mockSpeechProvider: SpeechProvider = {
  name: 'mock',
  async transcribe() {
    return '[Demo transcript] Aaj mujhe kis cheez par focus karna chahiye?'
  },
  synthesize() {
    demoReply ??= readFile(new URL('./demo-reply.mp3', import.meta.url))
    return demoReply
  },
}
