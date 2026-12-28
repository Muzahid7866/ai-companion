import type { RequestHandler } from 'express'
import { z } from 'zod'
import { currentSession } from '../middleware/auth.ts'
import { validatedQuery } from '../middleware/validate.ts'
import type { ChatService } from '../services/chat.ts'

const persona = z.enum(['companion', 'coach'])

// Length counts characters rather than UTF-16 units, matching the database check.
const text = z.string().trim().refine(value => value !== '' && [...value].length <= 2000)

export const chatSchema = z.object({ persona, text, memoryId: z.uuid().optional() }).strict()
export const personaQuerySchema = z.object({ persona }).strict()

type ChatInput = z.output<typeof chatSchema>
type PersonaQuery = z.output<typeof personaQuerySchema>

export function createChatController(chat: ChatService) {
  const send: RequestHandler = async (req, res) => {
    const { persona, text, memoryId } = req.body as ChatInput
    res.status(201).json(await chat.send(currentSession(res).ownerId, persona, text, memoryId))
  }

  const history: RequestHandler = async (_req, res) => {
    const { persona } = validatedQuery<PersonaQuery>(res)
    res.json({ items: await chat.history(currentSession(res).ownerId, persona) })
  }

  const clear: RequestHandler = async (_req, res) => {
    const { persona } = validatedQuery<PersonaQuery>(res)
    await chat.clear(currentSession(res).ownerId, persona)
    res.status(204).end()
  }

  return { send, history, clear }
}
