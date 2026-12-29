import type { RequestHandler } from 'express'
import { z } from 'zod'
import { currentSession } from '../middleware/auth.ts'
import { uploaded } from '../middleware/upload.ts'
import { validatedQuery } from '../middleware/validate.ts'
import type { ChatService } from '../services/chat.ts'

const persona = z.enum(['companion', 'coach'])

// Length counts characters rather than UTF-16 units, matching the database check.
// PostgreSQL text cannot hold a NUL character.
const text = z.string().trim().refine(value => value !== '' && !value.includes('\0') && [...value].length <= 2000)

export const chatSchema = z.object({ persona, text, memoryId: z.uuid().optional() }).strict()
export const personaQuerySchema = z.object({ persona }).strict()
export const voiceFieldsSchema = z.object({ persona, memoryId: z.uuid().optional() }).strict()

type ChatInput = z.output<typeof chatSchema>
type PersonaQuery = z.output<typeof personaQuerySchema>
type VoiceFields = z.output<typeof voiceFieldsSchema>

export function createChatController(chat: ChatService) {
  const send: RequestHandler = async (req, res) => {
    const { persona, text, memoryId } = req.body as ChatInput
    res.status(201).json(await chat.send(currentSession(res).ownerId, persona, text, memoryId))
  }

  const voice: RequestHandler = async (_req, res) => {
    const { fields: { persona, memoryId }, audio, seconds } = uploaded<VoiceFields>(res)
    res.status(201).json(await chat.sendVoice(currentSession(res).ownerId, persona, audio, seconds, memoryId))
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

  return { send, voice, history, clear }
}
