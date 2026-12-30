import { Router } from 'express'
import {
  chatSchema, createChatController, historyQuerySchema, messageChangeSchema, messageSearchSchema, personaQuerySchema,
  voiceFieldsSchema,
} from '../controllers/chat.ts'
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
    .post('/chat/stream', session, validateBody(chatSchema), controller.stream)
    .post('/voice', session, voiceUpload(voiceFieldsSchema), controller.voice)
    .get('/messages', session, validateQuery(historyQuerySchema), controller.history)
    .get('/messages/search', session, validateQuery(messageSearchSchema), controller.search)
    .patch('/messages/:id', session, validateBody(messageChangeSchema), controller.change)
    .delete('/messages/:id', session, rejectBody, controller.remove)
    .delete('/messages', session, rejectBody, validateQuery(personaQuerySchema), controller.clear)
}
