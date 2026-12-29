import type { RequestHandler } from 'express'
import { z } from 'zod'
import type { GoalChange, NewGoal, StepChange } from '../db/goals.ts'
import { dateOnly, notEmpty, optionalText, requiredText } from '../lib/fields.ts'
import { currentSession } from '../middleware/auth.ts'
import { pathId } from '../middleware/params.ts'
import { validatedQuery } from '../middleware/validate.ts'
import { MAX_STEPS, type GoalService } from '../services/goals.ts'

const title = requiredText(120)
const details = optionalText(500)
const status = z.enum(['active', 'done', 'archived'])
const stepText = requiredText(200)

export const goalSchema = z.object({
  title,
  details: details.default(''),
  targetDate: dateOnly.nullable().default(null),
  steps: z.array(stepText).max(MAX_STEPS).default([]),
}).strict()
export const goalChangeSchema = z.object({
  title: title.optional(),
  details: details.optional(),
  targetDate: dateOnly.nullable().optional(),
  status: status.optional(),
}).strict().refine(notEmpty)
export const goalQuerySchema = z.object({ status: status.optional() }).strict()
export const stepSchema = z.object({ text: stepText }).strict()
export const stepChangeSchema = z.object({ text: stepText.optional(), done: z.boolean().optional() }).strict().refine(notEmpty)

type GoalQuery = z.output<typeof goalQuerySchema>
type StepInput = z.output<typeof stepSchema>

export function createGoalController(goals: GoalService) {
  const list: RequestHandler = async (_req, res) => {
    res.json({ items: await goals.list(currentSession(res).ownerId, validatedQuery<GoalQuery>(res).status) })
  }

  const create: RequestHandler = async (req, res) => {
    res.status(201).json(await goals.create(currentSession(res).ownerId, req.body as NewGoal))
  }

  const change: RequestHandler = async (req, res) => {
    res.json(await goals.change(currentSession(res).ownerId, pathId(req, 'Goal'), req.body as GoalChange))
  }

  const remove: RequestHandler = async (req, res) => {
    await goals.remove(currentSession(res).ownerId, pathId(req, 'Goal'))
    res.status(204).end()
  }

  const addStep: RequestHandler = async (req, res) => {
    const { text } = req.body as StepInput
    res.status(201).json(await goals.addStep(currentSession(res).ownerId, pathId(req, 'Goal'), text))
  }

  const changeStep: RequestHandler = async (req, res) => {
    const [goalId, stepId] = [pathId(req, 'Goal'), pathId(req, 'Step', 'stepId')]
    res.json(await goals.changeStep(currentSession(res).ownerId, goalId, stepId, req.body as StepChange))
  }

  const removeStep: RequestHandler = async (req, res) => {
    const [goalId, stepId] = [pathId(req, 'Goal'), pathId(req, 'Step', 'stepId')]
    res.json(await goals.removeStep(currentSession(res).ownerId, goalId, stepId))
  }

  return { list, create, change, remove, addStep, changeStep, removeStep }
}
