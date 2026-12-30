import { Router } from 'express'
import {
  createGoalController, goalChangeSchema, goalQuerySchema, goalSchema, stepChangeSchema, stepSchema,
} from '../controllers/goals.ts'
import { requireSession } from '../middleware/auth.ts'
import { rejectBody, validateBody, validateQuery } from '../middleware/validate.ts'
import type { AuthService } from '../services/auth.ts'
import type { GoalService } from '../services/goals.ts'

export function goalRoutes(auth: AuthService, goals: GoalService): Router {
  const controller = createGoalController(goals)
  const session = requireSession(auth)
  return Router()
    .get('/goals', session, validateQuery(goalQuerySchema), controller.list)
    .post('/goals', session, validateBody(goalSchema), controller.create)
    .patch('/goals/:id', session, validateBody(goalChangeSchema), controller.change)
    .delete('/goals/:id', session, rejectBody, controller.remove)
    .post('/goals/:id/steps', session, validateBody(stepSchema), controller.addStep)
    .patch('/goals/:id/steps/:stepId', session, validateBody(stepChangeSchema), controller.changeStep)
    .delete('/goals/:id/steps/:stepId', session, rejectBody, controller.removeStep)
}
