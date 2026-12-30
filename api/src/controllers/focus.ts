import type { RequestHandler } from 'express'
import { z } from 'zod'
import { dateOnly, type dateRange } from '../lib/fields.ts'
import { currentSession } from '../middleware/auth.ts'
import { pathId } from '../middleware/params.ts'
import { validatedQuery } from '../middleware/validate.ts'
import type { FocusService } from '../services/focus.ts'

export const focusSchema = z.object({ day: dateOnly, minutes: z.int().min(1).max(180) }).strict()
export const focusDaySchema = z.object({ day: dateOnly }).strict()

type FocusInput = z.output<typeof focusSchema>
type FocusRange = z.output<typeof dateRange>
type FocusDay = z.output<typeof focusDaySchema>

export function createFocusController(focus: FocusService) {
  const save: RequestHandler = async (req, res) => {
    const { day, minutes } = req.body as FocusInput
    res.status(201).json(await focus.save(currentSession(res).ownerId, day, minutes))
  }

  const list: RequestHandler = async (_req, res) => {
    const { from, to } = validatedQuery<FocusRange>(res)
    res.json({ items: await focus.list(currentSession(res).ownerId, from, to) })
  }

  const summary: RequestHandler = async (_req, res) => {
    res.json(await focus.summary(currentSession(res).ownerId, validatedQuery<FocusDay>(res).day))
  }

  const remove: RequestHandler = async (req, res) => {
    await focus.remove(currentSession(res).ownerId, pathId(req, 'Focus session'))
    res.status(204).end()
  }

  return { save, list, summary, remove }
}
