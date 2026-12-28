import type { Pool } from 'pg'
import { findMemoryText } from '../db/memories.ts'
import { deleteMessages, insertMessage, latestMessages, type Message } from '../db/messages.ts'
import { transaction } from '../db/pool.ts'
import { ApiError } from '../lib/errors.ts'
import { logError } from '../lib/log.ts'
import type { AiProvider, Persona } from '../providers/ai/port.ts'

/** Contract 0.2: the model sees only the current persona's last 10 messages. */
export const CONTEXT_MESSAGES = 10
/** Contract 0.2: GET /messages returns the latest 50. */
export const HISTORY_MESSAGES = 50

export type Turn = { user: Message; assistant: Message }
export type ChatService = ReturnType<typeof createChatService>
type Options = { timeoutMs?: number }

export function createChatService(pool: Pool, ai: AiProvider, { timeoutMs = 30_000 }: Options = {}) {
  /** Any provider failure, timeout or empty reply becomes 503. The call is never retried. */
  async function askProvider(request: Parameters<AiProvider['reply']>[0]): Promise<string> {
    let timer: NodeJS.Timeout | undefined
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('AI provider timed out')), timeoutMs)
    })
    try {
      const reply = await Promise.race([ai.reply(request), timeout])
      if (typeof reply !== 'string' || reply.trim() === '') throw new Error('AI provider sent an empty reply')
      return reply
    } catch (error) {
      logError(`AI provider ${ai.name} failed`, error)
      throw new ApiError('PROVIDER_DOWN', 'The assistant is not available right now. Please try again')
    } finally {
      clearTimeout(timer)
    }
  }

  return {
    async send(ownerId: string, persona: Persona, text: string, memoryId?: string): Promise<Turn> {
      const note = memoryId === undefined ? undefined : await findMemoryText(pool, ownerId, memoryId)
      if (memoryId !== undefined && note === undefined) throw new ApiError('NOT_FOUND', 'Note not found')

      const history = (await latestMessages(pool, ownerId, persona, CONTEXT_MESSAGES))
        .map(({ role, text }) => ({ role, text }))
      const reply = await askProvider({ persona, history, text, ...(note === undefined ? {} : { note }) })

      // Both messages are saved together, and only after the provider answered.
      return transaction(pool, async client => ({
        user: await insertMessage(client, ownerId, persona, 'user', text),
        assistant: await insertMessage(client, ownerId, persona, 'assistant', reply),
      }))
    },

    history(ownerId: string, persona: Persona): Promise<Message[]> {
      return latestMessages(pool, ownerId, persona, HISTORY_MESSAGES)
    },

    clear(ownerId: string, persona: Persona): Promise<void> {
      return deleteMessages(pool, ownerId, persona)
    },
  }
}
