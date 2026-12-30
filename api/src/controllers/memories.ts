import type { RequestHandler } from 'express'
import { z } from 'zod'
import type { NewNote, NoteChange } from '../db/memories.ts'
import { notEmpty, requiredText } from '../lib/fields.ts'
import { currentSession } from '../middleware/auth.ts'
import { pathId } from '../middleware/params.ts'
import { validatedQuery } from '../middleware/validate.ts'
import type { MemoryService } from '../services/memories.ts'

const text = requiredText(500)
const category = z.enum(['general', 'personal', 'work', 'study', 'home', 'ideas'])

export const noteSchema = z.object({ text, category: category.optional(), pinned: z.boolean().optional() }).strict()
export const noteChangeSchema = noteSchema.partial().refine(notEmpty)

// An empty or blank q lists every note, as if it were left out.
export const noteQuerySchema = z.object({
  q: z.string().max(500).refine(value => !value.includes('\0')).transform(value => value.trim() || undefined).optional(),
  category: category.optional(),
}).strict()

type NoteQuery = z.output<typeof noteQuerySchema>

export function createMemoryController(memories: MemoryService) {
  const save: RequestHandler = async (req, res) => {
    res.status(201).json(await memories.save(currentSession(res).ownerId, req.body as NewNote))
  }

  const change: RequestHandler = async (req, res) => {
    res.json(await memories.change(currentSession(res).ownerId, pathId(req, 'Note'), req.body as NoteChange))
  }

  const list: RequestHandler = async (_req, res) => {
    const { q, category } = validatedQuery<NoteQuery>(res)
    res.json({ items: await memories.list(currentSession(res).ownerId, q, category) })
  }

  const remove: RequestHandler = async (req, res) => {
    await memories.remove(currentSession(res).ownerId, pathId(req, 'Note'))
    res.status(204).end()
  }

  return { save, change, list, remove }
}
