import type { Request } from 'express'
import { z } from 'zod'
import { ApiError } from '../lib/errors.ts'

const uuid = z.uuid()

/** A malformed id cannot name anything, so it gets the same answer as a missing one. */
export function pathId(req: Request, what: string, name = 'id'): string {
  const id = uuid.safeParse(req.params[name])
  if (!id.success) throw new ApiError('NOT_FOUND', `${what} not found`)
  return id.data
}
