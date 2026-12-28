import { Router } from 'express'
import { chatSchema, createChatController, personaQuerySchema, voiceFieldsSchema } from '../controllers/chat.ts'
import { requireSession } from '../middleware/auth.ts'
import { voiceUpload } from '../middleware/upload.ts'
import { rejectBody, validateBody, validateQuery } from '../middleware/validate.ts'
import type { AuthService } from '../services/auth.ts'
import type { ChatService } from '../services/chat.ts'

export function chatRoutes(auth: AuthService, chat: ChatService): Router {
  const controller = createChatController(chat)
  const session = requireSession(auth)
  return Router()
    .post('/chat', session, validateBody(chatSchema), controller.send)
    .post('/voice', session, voiceUpload(voiceFieldsSchema), controller.voice)
    .get('/messages', session, validateQuery(personaQuerySchema), controller.history)
    .delete('/messages', session, rejectBody, validateQuery(personaQuerySchema), controller.clear)
}
