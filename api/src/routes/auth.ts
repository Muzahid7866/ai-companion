import { Router } from 'express'
import { createAuthController, credentialsSchema, passwordChangeSchema, passwordSchema } from '../controllers/auth.ts'
import { requireSession } from '../middleware/auth.ts'
import { limitLogin, limitPasswordCheck, type AttemptLimiter } from '../middleware/rateLimit.ts'
import { rejectBody, validateBody } from '../middleware/validate.ts'
import type { AuthService } from '../services/auth.ts'

export function authRoutes(auth: AuthService, loginLimiter: AttemptLimiter, passwordLimiter: AttemptLimiter): Router {
  const controller = createAuthController(auth)
  const session = requireSession(auth)
  // Both routes check the password, so they share one count.
  const checkLimit = limitPasswordCheck(passwordLimiter)
  return Router()
    .post('/register', validateBody(credentialsSchema), controller.register)
    .post('/login', validateBody(credentialsSchema), limitLogin(loginLimiter), controller.login)
    .delete('/session', session, rejectBody, controller.logout)
    .get('/sessions', session, controller.sessions)
    .delete('/sessions', session, rejectBody, controller.endOtherSessions)
    .delete('/sessions/:id', session, rejectBody, controller.endSession)
    .put('/me/password', session, validateBody(passwordChangeSchema), checkLimit, controller.changePassword)
    .delete('/me', session, validateBody(passwordSchema), checkLimit, controller.deleteAccount)
}
