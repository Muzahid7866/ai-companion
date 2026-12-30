import type { RequestHandler } from 'express'
import { z } from 'zod'
import { dateOnly, dateRange, optionalText } from '../lib/fields.ts'
import { currentSession } from '../middleware/auth.ts'
import { pathDay } from '../middleware/params.ts'
import { validatedQuery } from '../middleware/validate.ts'
import type { MoodService } from '../services/moods.ts'

export const moodSchema = z.object({ mood: z.int().min(1).max(5), note: optionalText(1000).default('') }).strict()
export const moodDaySchema = z.object({ day: dateOnly }).strict()

type MoodInput = z.output<typeof moodSchema>
type MoodRange = z.output<typeof dateRange>
type MoodDay = z.output<typeof moodDaySchema>

export function createMoodController(moods: MoodService) {
  const save: RequestHandler = async (req, res) => {
    const { mood, note } = req.body as MoodInput
    res.json(await moods.save(currentSession(res).ownerId, pathDay(req), mood, note))
  }

  const list: RequestHandler = async (_req, res) => {
    const { from, to } = validatedQuery<MoodRange>(res)
    res.json({ items: await moods.list(currentSession(res).ownerId, from, to) })
  }

  const summary: RequestHandler = async (_req, res) => {
    res.json(await moods.summary(currentSession(res).ownerId, validatedQuery<MoodDay>(res).day))
  }

  const remove: RequestHandler = async (req, res) => {
    await moods.remove(currentSession(res).ownerId, pathDay(req))
    res.status(204).end()
  }

  return { save, list, summary, remove }
}
