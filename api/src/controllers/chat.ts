import type { RequestHandler } from 'express'
import { z } from 'zod'
import type { MessageChange, MessageSearch } from '../db/messages.ts'
import { notEmpty, requiredText } from '../lib/fields.ts'
import { currentSession } from '../middleware/auth.ts'
import { describeError } from '../middleware/errors.ts'
import { pathId } from '../middleware/params.ts'
import { uploaded } from '../middleware/upload.ts'
import { validatedQuery } from '../middleware/validate.ts'
import type { ChatService } from '../services/chat.ts'

const persona = z.enum(['companion', 'coach'])

const attached = { memoryId: z.uuid().optional(), goalId: z.uuid().optional() }

export const chatSchema = z.object({ persona, text: requiredText(2000), ...attached }).strict()
export const personaQuerySchema = z.object({ persona }).strict()
export const historyQuerySchema = z.object({ persona, before: z.uuid().optional() }).strict()
export const voiceFieldsSchema = z.object({ persona, ...attached }).strict()

/** Needs words to look for, starred=true, or both. */
export const messageSearchSchema = z.object({
  q: requiredText(200).optional(),
  starred: z.literal('true').transform(() => true).optional(),
  persona: persona.optional(),
}).strict().refine(value => value.q !== undefined || value.starred)

export const messageChangeSchema = z.object({
  starred: z.boolean().optional(),
  feedback: z.enum(['up', 'down']).nullable().optional(),
}).strict().refine(notEmpty)

type ChatInput = z.output<typeof chatSchema>
type PersonaQuery = z.output<typeof personaQuerySchema>
type HistoryQuery = z.output<typeof historyQuerySchema>
type VoiceFields = z.output<typeof voiceFieldsSchema>

export function createChatController(chat: ChatService) {
  const send: RequestHandler = async (req, res) => {
    const { persona, text, ...chosen } = req.body as ChatInput
    res.status(201).json(await chat.send(currentSession(res).ownerId, persona, text, chosen))
  }

  /**
   * One JSON object per line. Until the first line is sent, failures are ordinary error answers.
   * If the app goes away the turn is still finished and saved, as with POST /chat.
   */
  const stream: RequestHandler = async (req, res) => {
    const { persona, text, ...chosen } = req.body as ChatInput
    const line = (value: object) => {
      if (!res.headersSent) res.status(200).type('application/x-ndjson')
      if (!res.destroyed) res.write(JSON.stringify(value) + '\n')
    }
    try {
      const turn = await chat.send(currentSession(res).ownerId, persona, text, chosen, text => line({ type: 'text', text }))
      line({ type: 'done', turn })
    } catch (error) {
      if (!res.headersSent) throw error
      line({ type: 'error', ...describeError(error, req.method).body })
    }
    res.end()
  }

  const voice: RequestHandler = async (_req, res) => {
    const { fields: { persona, ...chosen }, audio, seconds } = uploaded<VoiceFields>(res)
    res.status(201).json(await chat.sendVoice(currentSession(res).ownerId, persona, audio, seconds, chosen))
  }

  const history: RequestHandler = async (_req, res) => {
    const { persona, before } = validatedQuery<HistoryQuery>(res)
    res.json(await chat.history(currentSession(res).ownerId, persona, before))
  }

  const search: RequestHandler = async (_req, res) => {
    res.json({ items: await chat.search(currentSession(res).ownerId, validatedQuery<MessageSearch>(res)) })
  }

  const change: RequestHandler = async (req, res) => {
    res.json(await chat.change(currentSession(res).ownerId, pathId(req, 'Message'), req.body as MessageChange))
  }

  const remove: RequestHandler = async (req, res) => {
    await chat.remove(currentSession(res).ownerId, pathId(req, 'Message'))
    res.status(204).end()
  }

  const clear: RequestHandler = async (_req, res) => {
    const { persona } = validatedQuery<PersonaQuery>(res)
    await chat.clear(currentSession(res).ownerId, persona)
    res.status(204).end()
  }

  return { send, stream, voice, history, search, change, remove, clear }
}
