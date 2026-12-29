import type { RequestHandler } from 'express'
import { z } from 'zod'
import { ApiError } from '../lib/errors.ts'
import { currentSession } from '../middleware/auth.ts'
import { validatedQuery } from '../middleware/validate.ts'
import type { MemoryService } from '../services/memories.ts'

// Length counts characters rather than UTF-16 units, matching the database check.
// PostgreSQL text cannot hold a NUL character.
const noteText = z.string().trim().refine(value => value !== '' && !value.includes('\0') && [...value].length <= 500)

export const noteSchema = z.object({ text: noteText }).strict()

// An empty or blank q lists every note, as if it were left out.
export const noteQuerySchema = z.object({
  q: z.string().max(500).refine(value => !value.includes('\0')).transform(value => value.trim() || undefined).optional(),
}).strict()

const noteId = z.uuid()

type NoteInput = z.output<typeof noteSchema>
type NoteQuery = z.output<typeof noteQuerySchema>

export function createMemoryController(memories: MemoryService) {
  const save: RequestHandler = async (req, res) => {
    const { text } = req.body as NoteInput
    res.status(201).json(await memories.save(currentSession(res).ownerId, text))
  }

  const list: RequestHandler = async (_req, res) => {
    const { q } = validatedQuery<NoteQuery>(res)
    res.json({ items: await memories.list(currentSession(res).ownerId, q) })
  }

  const remove: RequestHandler = async (req, res) => {
    const id = noteId.safeParse(req.params.id)
    // A malformed id cannot name any note, so it gets the same answer as a missing one.
    if (!id.success) throw new ApiError('NOT_FOUND', 'Note not found')
    await memories.remove(currentSession(res).ownerId, id.data)
    res.status(204).end()
  }

  return { save, list, remove }
}
