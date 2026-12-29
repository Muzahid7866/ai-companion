import type { Request, RequestHandler } from 'express'
import { z } from 'zod'
import { ApiError } from '../lib/errors.ts'
import { dateOnly, optionalText } from '../lib/fields.ts'
import { currentSession } from '../middleware/auth.ts'
import { validatedQuery } from '../middleware/validate.ts'
import type { MoodService } from '../services/moods.ts'

const MAX_RANGE_MS = 366 * 86_400_000

export const moodSchema = z.object({ mood: z.int().min(1).max(5), note: optionalText(1000).default('') }).strict()
export const moodRangeSchema = z.object({ from: dateOnly, to: dateOnly }).strict()
  .refine(({ from, to }) => from <= to && Date.parse(to) - Date.parse(from) <= MAX_RANGE_MS)
export const moodDaySchema = z.object({ day: dateOnly }).strict()

type MoodInput = z.output<typeof moodSchema>
type MoodRange = z.output<typeof moodRangeSchema>
type MoodDay = z.output<typeof moodDaySchema>

function pathDay(req: Request): string {
  const day = dateOnly.safeParse(req.params.day)
  if (!day.success) throw new ApiError('INVALID_INPUT', 'Use a date like 2026-12-29')
  return day.data
}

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
