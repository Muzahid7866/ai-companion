import { Router } from 'express'
import { createHabitController, habitChangeSchema, habitDaySchema, habitSchema } from '../controllers/habits.ts'
import { requireSession } from '../middleware/auth.ts'
import { rejectBody, validateBody, validateQuery } from '../middleware/validate.ts'
import type { AuthService } from '../services/auth.ts'
import type { HabitService } from '../services/habits.ts'

export function habitRoutes(auth: AuthService, habits: HabitService): Router {
  const controller = createHabitController(habits)
  const session = requireSession(auth)
  return Router()
    .get('/habits', session, validateQuery(habitDaySchema), controller.list)
    .post('/habits', session, validateBody(habitSchema), controller.create)
    .patch('/habits/:id', session, validateBody(habitChangeSchema), controller.change)
    .delete('/habits/:id', session, rejectBody, controller.remove)
    .put('/habits/:id/days/:day', session, rejectBody, controller.mark)
    .delete('/habits/:id/days/:day', session, rejectBody, controller.clear)
}
