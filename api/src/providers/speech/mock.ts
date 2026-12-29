import { readFile } from 'node:fs/promises'
import type { SpeechProvider } from './port.ts'

/** Fails every call, to show an outage in a demo. Makes no network calls. */
export const mockDownSpeechProvider: SpeechProvider = {
  name: 'mock-down',
  async transcribe() {
    throw new Error('Simulated outage')
  },
  async synthesize() {
    throw new Error('Simulated outage')
  },
}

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
