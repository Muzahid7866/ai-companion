import type { RequestHandler } from 'express'
import { z } from 'zod'
import { HABIT_ICONS, type HabitChange, type NewHabit } from '../db/habits.ts'
import { dateOnly, notEmpty, requiredText } from '../lib/fields.ts'
import { currentSession } from '../middleware/auth.ts'
import { pathDay, pathId } from '../middleware/params.ts'
import { validatedQuery } from '../middleware/validate.ts'
import type { HabitService } from '../services/habits.ts'

const title = requiredText(60)
const icon = z.enum(HABIT_ICONS)

export const habitSchema = z.object({ title, icon: icon.default('star') }).strict()
export const habitChangeSchema = z.object({ title: title.optional(), icon: icon.optional() }).strict().refine(notEmpty)
export const habitDaySchema = z.object({ day: dateOnly }).strict()

type HabitDay = z.output<typeof habitDaySchema>

export function createHabitController(habits: HabitService) {
  const list: RequestHandler = async (_req, res) => {
    res.json({ items: await habits.list(currentSession(res).ownerId, validatedQuery<HabitDay>(res).day) })
  }

  const create: RequestHandler = async (req, res) => {
    res.status(201).json(await habits.create(currentSession(res).ownerId, req.body as NewHabit))
  }

  const change: RequestHandler = async (req, res) => {
    res.json(await habits.change(currentSession(res).ownerId, pathId(req, 'Habit'), req.body as HabitChange))
  }

  const remove: RequestHandler = async (req, res) => {
    await habits.remove(currentSession(res).ownerId, pathId(req, 'Habit'))
    res.status(204).end()
  }

  const mark: RequestHandler = async (req, res) => {
    await habits.mark(currentSession(res).ownerId, pathId(req, 'Habit'), pathDay(req))
    res.status(204).end()
  }

  const clear: RequestHandler = async (req, res) => {
    await habits.clear(currentSession(res).ownerId, pathId(req, 'Habit'), pathDay(req))
    res.status(204).end()
  }

  return { list, create, change, remove, mark, clear }
}
