import { Router } from 'express'
import { createMoodController, moodDaySchema, moodSchema } from '../controllers/moods.ts'
import { dateRange } from '../lib/fields.ts'
import { requireSession } from '../middleware/auth.ts'
import { rejectBody, validateBody, validateQuery } from '../middleware/validate.ts'
import type { AuthService } from '../services/auth.ts'
import type { MoodService } from '../services/moods.ts'

export function moodRoutes(auth: AuthService, moods: MoodService): Router {
  const controller = createMoodController(moods)
  const session = requireSession(auth)
  return Router()
    .get('/moods', session, validateQuery(dateRange), controller.list)
    .get('/moods/summary', session, validateQuery(moodDaySchema), controller.summary)
    .put('/moods/:day', session, validateBody(moodSchema), controller.save)
    .delete('/moods/:day', session, rejectBody, controller.remove)
}
