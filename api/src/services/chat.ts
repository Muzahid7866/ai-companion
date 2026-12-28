import type { Pool } from 'pg'
import { findMemoryText } from '../db/memories.ts'
import { deleteMessages, insertMessage, latestMessages, type Message } from '../db/messages.ts'
import { transaction } from '../db/pool.ts'
import { ApiError } from '../lib/errors.ts'
import { logError } from '../lib/log.ts'
import type { AiProvider, Persona } from '../providers/ai/port.ts'
import type { SpeechProvider } from '../providers/speech/port.ts'
import type { DailyLimit } from './usage.ts'

/** Contract 0.2: the model sees only the current persona's last 10 messages. */
export const CONTEXT_MESSAGES = 10
/** Contract 0.2: GET /messages returns the latest 50. */
export const HISTORY_MESSAGES = 50

export type Turn = { user: Message; assistant: Message }
export type VoiceTurn = Turn & { audioBase64: string }
export type ChatService = ReturnType<typeof createChatService>

type Providers = { ai: AiProvider; speech: SpeechProvider; limit: DailyLimit; timeoutMs?: number }

export function createChatService(pool: Pool, { ai, speech, limit, timeoutMs = 30_000 }: Providers) {
  /** Any provider failure, timeout or empty answer becomes 503. The call is never retried. */
  async function callProvider<T>(name: string, call: () => Promise<T>, usable: (value: T) => boolean): Promise<T> {
    let timer: NodeJS.Timeout | undefined
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Provider timed out')), timeoutMs)
    })
    try {
      const value = await Promise.race([call(), timeout])
      if (!usable(value)) throw new Error('Provider sent an empty answer')
      return value
    } catch (error) {
      logError(`Provider ${name} failed`, error)
      throw new ApiError('PROVIDER_DOWN', 'The assistant is not available right now. Please try again')
    } finally {
      clearTimeout(timer)
    }
  }

  const nonblank = (value: unknown) => typeof value === 'string' && value.trim() !== ''

  async function selectedNote(ownerId: string, memoryId?: string): Promise<string | undefined> {
    if (memoryId === undefined) return undefined
    const note = await findMemoryText(pool, ownerId, memoryId)
    if (note === undefined) throw new ApiError('NOT_FOUND', 'Note not found')
    return note
  }

  /** Runs provider work under the daily limit; a provider failure gives the call back. */
  async function limited<T>(ownerId: string, work: () => Promise<T>): Promise<T> {
    if (!limit.take(ownerId)) throw new ApiError('LIMIT', 'Daily limit reached. Please try again tomorrow')
    try {
      return await work()
    } catch (error) {
      if (error instanceof ApiError && error.code === 'PROVIDER_DOWN') limit.refund(ownerId)
      throw error
    }
  }

  async function reply(ownerId: string, persona: Persona, text: string, note?: string): Promise<string> {
    const history = (await latestMessages(pool, ownerId, persona, CONTEXT_MESSAGES))
      .map(({ role, text }) => ({ role, text }))
    const request = { persona, history, text, ...(note === undefined ? {} : { note }) }
    return callProvider(`ai/${ai.name}`, () => ai.reply(request), nonblank)
  }

  /** Both messages are saved together, and only after every provider answered. */
  function saveTurn(ownerId: string, persona: Persona, text: string, answer: string): Promise<Turn> {
    return transaction(pool, async client => ({
      user: await insertMessage(client, ownerId, persona, 'user', text),
      assistant: await insertMessage(client, ownerId, persona, 'assistant', answer),
    }))
  }

  return {
    async send(ownerId: string, persona: Persona, text: string, memoryId?: string): Promise<Turn> {
      const note = await selectedNote(ownerId, memoryId)
      const answer = await limited(ownerId, () => reply(ownerId, persona, text, note))
      return saveTurn(ownerId, persona, text, answer)
    },

    /** The audio is only passed to the speech provider and is never stored. */
    async sendVoice(ownerId: string, persona: Persona, audio: Buffer, memoryId?: string): Promise<VoiceTurn> {
      const note = await selectedNote(ownerId, memoryId)
      const { transcript, answer, spoken } = await limited(ownerId, async () => {
        const heard = await callProvider(`speech/${speech.name}`, () => speech.transcribe(audio), nonblank)
        const transcript = heard.trim()
        if ([...transcript].length > 2000) throw new ApiError('INVALID_INPUT', 'The recording is too long')
        const answer = await reply(ownerId, persona, transcript, note)
        const spoken = await callProvider(`speech/${speech.name}`, () => speech.synthesize(answer),
          value => Buffer.isBuffer(value) && value.length > 0)
        return { transcript, answer, spoken }
      })
      const turn = await saveTurn(ownerId, persona, transcript, answer)
      return { ...turn, audioBase64: spoken.toString('base64') }
    },

    history(ownerId: string, persona: Persona): Promise<Message[]> {
      return latestMessages(pool, ownerId, persona, HISTORY_MESSAGES)
    },

    clear(ownerId: string, persona: Persona): Promise<void> {
      return deleteMessages(pool, ownerId, persona)
    },
  }
}
