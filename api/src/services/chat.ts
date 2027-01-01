import type { Pool } from 'pg'
import { findGoal, type Goal } from '../db/goals.ts'
import { findMemoryText, listMemories } from '../db/memories.ts'
import {
  deleteMessage, deleteMessages, findMessageSeq, insertMessage, latestMessages, searchMessages, updateMessage,
  type FoundMessage, type Message, type MessageChange, type MessageSearch,
} from '../db/messages.ts'
import { transaction } from '../db/pool.ts'
import { findReplySettings } from '../db/settings.ts'
import { refundUsage, takeUsage, type UsageLimits } from '../db/usage.ts'
import { CRISIS_REPLY, isCrisis } from '../lib/crisis.ts'
import { ApiError, ownerRequired } from '../lib/errors.ts'
import { logError } from '../lib/log.ts'
import { parseReply, visibleText, type Reply } from '../lib/reply.ts'
import type { AiProvider, Persona, ReplySettings } from '../providers/ai/port.ts'
import type { SpeechProvider } from '../providers/speech/port.ts'

/** Contract 0.2: the model sees only the current persona's last 10 messages. */
export const CONTEXT_MESSAGES = 10
/** Contract 0.2: GET /messages returns the latest 50. */
export const HISTORY_MESSAGES = 50
/** Contract 0.4: a message search returns at most the newest 50 matches. */
const SEARCH_MESSAGES = 50
/**
 * All provider work in one request. The app gives up after 20 seconds, so the server must stop
 * first: otherwise it saves a turn, and pays for it, after the app has already shown a failure.
 */
const PROVIDER_TIMEOUT_MS = 15_000

/** suggestion is a note the app may offer to save. It is not stored with the messages. */
export type Turn = { user: Message; assistant: Message; suggestion?: string }
export type MessagePage = { items: Message[]; hasMore: boolean }
/** Items the user attached to this one message. */
export type Attached = { memoryId?: string | undefined; goalId?: string | undefined }
type AttachedText = { note?: string; goal?: string }
export type VoiceTurn = Turn & { audioBase64: string }
export type ChatService = ReturnType<typeof createChatService>

function describeGoal({ title, details, targetDate, status, steps }: Goal): string {
  return [
    `${title} (${status}${targetDate ? `, target date ${targetDate}` : ''})`,
    ...(details ? [details] : []),
    ...steps.map(step => `- [${step.done ? 'done' : 'to do'}] ${step.text}`),
  ].join('\n')
}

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

  /** Only the items the user chose for this message ever reach the provider. */
  async function attachedText(ownerId: string, { memoryId, goalId }: Attached): Promise<AttachedText> {
    const attached: AttachedText = {}
    if (memoryId !== undefined) {
      const note = await findMemoryText(pool, ownerId, memoryId)
      if (note === undefined) throw new ApiError('NOT_FOUND', 'Note not found')
      attached.note = note
    }
    if (goalId !== undefined) {
      const goal = await findGoal(pool, ownerId, goalId)
      if (goal === undefined) throw new ApiError('NOT_FOUND', 'Goal not found')
      attached.goal = describeGoal(goal)
    }
    return attached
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

  /** A long spoken reply would not fit the deadline, so voice notes get a medium one at most. */
  async function replySettings(ownerId: string, spoken: boolean): Promise<ReplySettings> {
    const settings = await findReplySettings(pool, ownerId)
    if (!settings) throw new ApiError('UNAUTHORIZED', 'Sign in again')
    return spoken && settings.replyLength === 'long' ? { ...settings, replyLength: 'medium' } : settings
  }

  async function reply(
    signal: AbortSignal, ownerId: string, persona: Persona, text: string, attached: AttachedText, spoken: boolean,
    onText?: (text: string) => void,
  ): Promise<Reply> {
    const settings = await replySettings(ownerId, spoken)
    const history = (await latestMessages(pool, ownerId, persona, CONTEXT_MESSAGES))
      .map(({ role, text }) => ({ role, text }))
    const request = { persona, history, text, settings, ...attached }
    // A provider that keeps sending after the deadline must not reach the app.
    const show = onText && visibleText(piece => { if (!signal.aborted) onText(piece) })
    const answer = parseReply(await callProvider(`ai/${ai.name}`, signal, () => ai.reply(request, signal, show),
      value => nonblank(value) && parseReply(value).text !== ''))
    if (answer.suggestion === undefined) return answer
    const saved = await listMemories(pool, ownerId, answer.suggestion)
    return saved.length ? { text: answer.text } : answer
  }

  /** Both messages are saved together, and only after every provider answered. */
  async function saveTurn(ownerId: string, persona: Persona, text: string, { text: answer, suggestion }: Reply): Promise<Turn> {
    const turn = await ownerRequired(transaction(pool, async client => ({
      user: await insertMessage(client, ownerId, persona, 'user', text),
      assistant: await insertMessage(client, ownerId, persona, 'assistant', answer),
    })))
    return suggestion === undefined ? turn : { ...turn, suggestion }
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
    /** With onText, the reply is also passed on piece by piece. It is still saved only when complete. */
    async send(
      ownerId: string, persona: Persona, text: string, chosen: Attached = {}, onText?: (text: string) => void,
    ): Promise<Turn> {
      // No provider, daily limit or deleted attachment stands between the user and the helpline.
      if (isCrisis(text)) return saveTurn(ownerId, persona, text, { text: CRISIS_REPLY })
      const attached = await attachedText(ownerId, chosen)
      const answer = await limited(ownerId, 0, signal => reply(signal, ownerId, persona, text, attached, false, onText))
      return saveTurn(ownerId, persona, text, answer)
    },

    /** The audio is only passed to the speech provider and is never stored. */
    async sendVoice(
      ownerId: string, persona: Persona, audio: Buffer, seconds: number, chosen: Attached = {},
    ): Promise<VoiceTurn> {
      const attached = await attachedText(ownerId, chosen)
      const { transcript, answer, spoken } = await limited(ownerId, Math.ceil(seconds), async signal => {
        const heard = await callProvider(`speech/${speech.name}`, signal,
          () => speech.transcribe(audio, signal), nonblank)
        const transcript = heard.trim()
        if ([...transcript].length > 2000) throw new ApiError('INVALID_INPUT', 'The recording is too long')
        if (isCrisis(transcript))
          return { transcript, answer: { text: CRISIS_REPLY }, spoken: await speakCrisisReply(signal) }
        const answer = await reply(signal, ownerId, persona, transcript, attached, true)
        return { transcript, answer, spoken: await speak(signal, answer.text) }
      })
      const turn = await saveTurn(ownerId, persona, transcript, answer)
      return { ...turn, audioBase64: spoken.toString('base64') }
    },

    /** The latest 50 messages, or the 50 just before the given one. One extra row shows if there are more. */
    async history(ownerId: string, persona: Persona, before?: string): Promise<MessagePage> {
      const seq = before === undefined ? undefined : await findMessageSeq(pool, ownerId, persona, before)
      if (before !== undefined && seq === undefined) throw new ApiError('NOT_FOUND', 'Message not found')
      const rows = await latestMessages(pool, ownerId, persona, HISTORY_MESSAGES + 1, seq)
      return { items: rows.slice(-HISTORY_MESSAGES), hasMore: rows.length > HISTORY_MESSAGES }
    },

    search(ownerId: string, search: MessageSearch): Promise<FoundMessage[]> {
      return searchMessages(pool, ownerId, search, SEARCH_MESSAGES)
    },

    /** Feedback is stored for the user only and is never sent to the provider. */
    async change(ownerId: string, id: string, change: MessageChange): Promise<Message> {
      const message = await updateMessage(pool, ownerId, id, change)
      if (message === 'not-a-reply') throw new ApiError('INVALID_INPUT', 'Only replies can get feedback')
      if (!message) throw new ApiError('NOT_FOUND', 'Message not found')
      return message
    },

    async remove(ownerId: string, id: string): Promise<void> {
      if (!await deleteMessage(pool, ownerId, id)) throw new ApiError('NOT_FOUND', 'Message not found')
    },

    clear(ownerId: string, persona: Persona): Promise<void> {
      return deleteMessages(pool, ownerId, persona)
    },
  }
}
