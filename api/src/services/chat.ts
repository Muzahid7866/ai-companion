import type { Pool } from 'pg'
import { findMemoryText } from '../db/memories.ts'
import { deleteMessages, insertMessage, latestMessages, type Message } from '../db/messages.ts'
import { transaction } from '../db/pool.ts'
import { refundUsage, takeUsage, type UsageLimits } from '../db/usage.ts'
import { CRISIS_REPLY, isCrisis } from '../lib/crisis.ts'
import { ApiError, isMissingOwner } from '../lib/errors.ts'
import { logError } from '../lib/log.ts'
import type { AiProvider, Persona } from '../providers/ai/port.ts'
import type { SpeechProvider } from '../providers/speech/port.ts'

/** Contract 0.2: the model sees only the current persona's last 10 messages. */
export const CONTEXT_MESSAGES = 10
/** Contract 0.2: GET /messages returns the latest 50. */
export const HISTORY_MESSAGES = 50
/**
 * All provider work in one request. The app gives up after 20 seconds, so the server must stop
 * first: otherwise it saves a turn, and pays for it, after the app has already shown a failure.
 */
const PROVIDER_TIMEOUT_MS = 15_000

export type Turn = { user: Message; assistant: Message }
export type VoiceTurn = Turn & { audioBase64: string }
export type ChatService = ReturnType<typeof createChatService>

type Providers = { ai: AiProvider; speech: SpeechProvider; limits: UsageLimits; timeoutMs?: number }

export function createChatService(pool: Pool, { ai, speech, limits, timeoutMs = PROVIDER_TIMEOUT_MS }: Providers) {
  /** Any provider failure, timeout or empty answer becomes 503. The call is never retried. */
  async function callProvider<T>(
    name: string, signal: AbortSignal, call: () => Promise<T>, usable: (value: T) => boolean,
  ): Promise<T> {
    let onAbort = () => {}
    const timeout = new Promise<never>((_, reject) => {
      onAbort = () => reject(new Error('Provider timed out'))
      signal.addEventListener('abort', onAbort, { once: true })
    })
    try {
      if (signal.aborted) throw new Error('Provider timed out')
      const value = await Promise.race([call(), timeout])
      if (!usable(value)) throw new Error('Provider sent an empty answer')
      return value
    } catch (error) {
      logError(`Provider ${name} failed`, error)
      throw new ApiError('PROVIDER_DOWN', 'The assistant is not available right now. Please try again')
    } finally {
      signal.removeEventListener('abort', onAbort)
    }
  }

  const nonblank = (value: unknown) => typeof value === 'string' && value.trim() !== ''

  async function selectedNote(ownerId: string, memoryId?: string): Promise<string | undefined> {
    if (memoryId === undefined) return undefined
    const note = await findMemoryText(pool, ownerId, memoryId)
    if (note === undefined) throw new ApiError('NOT_FOUND', 'Note not found')
    return note
  }

  /** An account deleted during the request ends it like any other lost session. */
  async function ownerRequired<T>(write: Promise<T>): Promise<T> {
    try {
      return await write
    } catch (error) {
      if (isMissingOwner(error)) throw new ApiError('UNAUTHORIZED', 'Sign in again')
      throw error
    }
  }

  /** Runs provider work under the daily limit and one deadline; a provider failure gives the call back. */
  async function limited<T>(
    ownerId: string, voiceSeconds: number, work: (signal: AbortSignal) => Promise<T>,
  ): Promise<T> {
    const day = await ownerRequired(takeUsage(pool, ownerId, voiceSeconds, limits))
    if (day === undefined) throw new ApiError('LIMIT', 'Daily limit reached. Please try again tomorrow')
    const deadline = new AbortController()
    const timer = setTimeout(() => deadline.abort(), timeoutMs)
    try {
      return await work(deadline.signal)
    } catch (error) {
      if (error instanceof ApiError && error.code === 'PROVIDER_DOWN') 
        await refundUsage(pool, ownerId, day, voiceSeconds)
          .catch(failure => logError('Could not refund usage', failure))
      throw error
    } finally {
      clearTimeout(timer)
    }
  }

  async function reply(
    signal: AbortSignal, ownerId: string, persona: Persona, text: string, note?: string,
  ): Promise<string> {
    const history = (await latestMessages(pool, ownerId, persona, CONTEXT_MESSAGES))
      .map(({ role, text }) => ({ role, text }))
    const request = { persona, history, text, ...(note === undefined ? {} : { note }) }
    return callProvider(`ai/${ai.name}`, signal, () => ai.reply(request, signal), nonblank)
  }

  /** Both messages are saved together, and only after every provider answered. */
  function saveTurn(ownerId: string, persona: Persona, text: string, answer: string): Promise<Turn> {
    return ownerRequired(transaction(pool, async client => ({
      user: await insertMessage(client, ownerId, persona, 'user', text),
      assistant: await insertMessage(client, ownerId, persona, 'assistant', answer),
    })))
  }

  function speak(signal: AbortSignal, text: string): Promise<Buffer> {
    return callProvider(`speech/${speech.name}`, signal, () => speech.synthesize(text, signal),
      value => Buffer.isBuffer(value) && value.length > 0)
  }

  /** The helpline text must arrive even when speech is down, so its audio may be empty. */
  function speakCrisisReply(signal: AbortSignal): Promise<Buffer> {
    return speak(signal, CRISIS_REPLY).catch(() => Buffer.alloc(0))
  }

  return {
    async send(ownerId: string, persona: Persona, text: string, memoryId?: string): Promise<Turn> {
      const note = await selectedNote(ownerId, memoryId)
      // No provider and no daily limit stands between the user and the helpline.
      const answer = isCrisis(text) ? CRISIS_REPLY
        : await limited(ownerId, 0, signal => reply(signal, ownerId, persona, text, note))
      return saveTurn(ownerId, persona, text, answer)
    },

    /** The audio is only passed to the speech provider and is never stored. */
    async sendVoice(
      ownerId: string, persona: Persona, audio: Buffer, seconds: number, memoryId?: string,
    ): Promise<VoiceTurn> {
      const note = await selectedNote(ownerId, memoryId)
      const { transcript, answer, spoken } = await limited(ownerId, Math.ceil(seconds), async signal => {
        const heard = await callProvider(`speech/${speech.name}`, signal,
          () => speech.transcribe(audio, signal), nonblank)
        const transcript = heard.trim()
        if ([...transcript].length > 2000) throw new ApiError('INVALID_INPUT', 'The recording is too long')
        if (isCrisis(transcript))
          return { transcript, answer: CRISIS_REPLY, spoken: await speakCrisisReply(signal) }
        const answer = await reply(signal, ownerId, persona, transcript, note)
        return { transcript, answer, spoken: await speak(signal, answer) }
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
