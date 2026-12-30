import { Router } from 'express'
import { createProfileController, detailsSchema } from '../controllers/profile.ts'
import { requireSession } from '../middleware/auth.ts'
import { validateBody } from '../middleware/validate.ts'
import type { AuthService } from '../services/auth.ts'
import type { ProfileService } from '../services/profile.ts'

/** DELETE /me is in auth.ts, because it checks the password. */
export function profileRoutes(auth: AuthService, profiles: ProfileService): Router {
  const controller = createProfileController(profiles)
  const session = requireSession(auth)
  return Router()
    .get('/me', session, controller.show)
    .put('/me', session, validateBody(detailsSchema), controller.save)
}
