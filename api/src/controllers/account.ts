import type { RequestHandler } from 'express'
import { z } from 'zod'
import { currentSession } from '../middleware/auth.ts'
import type { ReplySettings } from '../providers/ai/port.ts'
import type { AccountService } from '../services/account.ts'

/** All three fields are required. */
export const settingsSchema = z.object({
  replyLength: z.enum(['short', 'medium', 'long']),
  replyLanguage: z.enum(['auto', 'English', 'Hindi', 'Hinglish']),
  replyTone: z.enum(['gentle', 'balanced', 'direct']),
}).strict()

export function createAccountController(account: AccountService) {
  const settings: RequestHandler = async (_req, res) => {
    res.json(await account.settings(currentSession(res).ownerId))
  }

  const saveSettings: RequestHandler = async (req, res) => {
    res.json(await account.saveSettings(currentSession(res).ownerId, req.body as ReplySettings))
  }

  const usage: RequestHandler = async (_req, res) => {
    res.json(await account.usage(currentSession(res).ownerId))
  }

  const exportAll: RequestHandler = async (_req, res) => {
    res.json(await account.exportAll(currentSession(res).ownerId))
  }

  return { settings, saveSettings, usage, exportAll }
}
