import { Router } from 'express'
import { createMemoryController, noteChangeSchema, noteQuerySchema, noteSchema } from '../controllers/memories.ts'
import { requireSession } from '../middleware/auth.ts'
import { rejectBody, validateBody, validateQuery } from '../middleware/validate.ts'
import type { AuthService } from '../services/auth.ts'
import type { MemoryService } from '../services/memories.ts'

export function memoryRoutes(auth: AuthService, memories: MemoryService): Router {
  const controller = createMemoryController(memories)
  const session = requireSession(auth)
  return Router()
    .post('/memories', session, validateBody(noteSchema), controller.save)
    .get('/memories', session, validateQuery(noteQuerySchema), controller.list)
    .patch('/memories/:id', session, validateBody(noteChangeSchema), controller.change)
    .delete('/memories/:id', session, rejectBody, controller.remove)
}
