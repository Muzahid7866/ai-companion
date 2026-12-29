import { Router } from 'express'
import { createAccountController, settingsSchema } from '../controllers/account.ts'
import { requireSession } from '../middleware/auth.ts'
import { validateBody } from '../middleware/validate.ts'
import type { AccountService } from '../services/account.ts'
import type { AuthService } from '../services/auth.ts'

export function accountRoutes(auth: AuthService, account: AccountService): Router {
  const controller = createAccountController(account)
  const session = requireSession(auth)
  return Router()
    .get('/settings', session, controller.settings)
    .put('/settings', session, validateBody(settingsSchema), controller.saveSettings)
    .get('/usage', session, controller.usage)
    .get('/me/export', session, controller.exportAll)
}
