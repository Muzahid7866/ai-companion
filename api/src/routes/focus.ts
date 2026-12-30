import { Router } from 'express'
import { createFocusController, focusDaySchema, focusSchema } from '../controllers/focus.ts'
import { dateRange } from '../lib/fields.ts'
import { requireSession } from '../middleware/auth.ts'
import { rejectBody, validateBody, validateQuery } from '../middleware/validate.ts'
import type { AuthService } from '../services/auth.ts'
import type { FocusService } from '../services/focus.ts'

export function focusRoutes(auth: AuthService, focus: FocusService): Router {
  const controller = createFocusController(focus)
  const session = requireSession(auth)
  return Router()
    .get('/focus', session, validateQuery(dateRange), controller.list)
    .get('/focus/summary', session, validateQuery(focusDaySchema), controller.summary)
    .post('/focus', session, validateBody(focusSchema), controller.save)
    .delete('/focus/:id', session, rejectBody, controller.remove)
}
