import { Router } from 'express'
import { createAuthController, credentialsSchema, passwordSchema } from '../controllers/auth.ts'
import { requireSession } from '../middleware/auth.ts'
import { limitLogin, type AttemptLimiter } from '../middleware/rateLimit.ts'
import { rejectBody, validateBody } from '../middleware/validate.ts'
import type { AuthService } from '../services/auth.ts'

export function authRoutes(auth: AuthService, loginLimiter: AttemptLimiter): Router {
  const controller = createAuthController(auth)
  const session = requireSession(auth)
  return Router()
    .post('/register', validateBody(credentialsSchema), controller.register)
    .post('/login', validateBody(credentialsSchema), limitLogin(loginLimiter), controller.login)
    .delete('/session', session, rejectBody, controller.logout)
    .delete('/me', session, validateBody(passwordSchema), controller.deleteAccount)
}
