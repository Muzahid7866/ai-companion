import type { RequestHandler } from 'express'
import { z } from 'zod'
import { currentSession } from '../middleware/auth.ts'
import type { ProfileService } from '../services/profile.ts'

// Same rules as mobile/src/services/profile.ts. Length counts characters rather than UTF-16 units.
const line = z.string().trim().refine(value => [...value].length <= 80 && !/[\u0000-\u001f\u007f]/.test(value))
const phone = z.string().trim().refine(value =>
  value === '' || /^\+?[0-9 ()-]{7,24}$/.test(value) && /^\d{7,15}$/.test(value.replace(/\D/g, '')))

/** All four fields are required. An empty name, phone or city clears it. */
export const detailsSchema = z.object({
  name: line,
  phone,
  city: line,
  language: z.enum(['English', 'Hindi', 'Hinglish']),
}).strict()

type DetailsInput = z.output<typeof detailsSchema>

export function createProfileController(profiles: ProfileService) {
  const show: RequestHandler = async (_req, res) => {
    res.json(await profiles.get(currentSession(res).ownerId))
  }

  const save: RequestHandler = async (req, res) => {
    res.json(await profiles.save(currentSession(res).ownerId, req.body as DetailsInput))
  }

  return { show, save }
}
