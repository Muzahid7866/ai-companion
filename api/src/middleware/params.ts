import type { Request } from 'express'
import { z } from 'zod'
import { ApiError } from '../lib/errors.ts'
import { dateOnly } from '../lib/fields.ts'

const uuid = z.uuid()

/** A malformed id cannot name anything, so it gets the same answer as a missing one. */
export function pathId(req: Request, what: string, name = 'id'): string {
  const id = uuid.safeParse(req.params[name])
  if (!id.success) throw new ApiError('NOT_FOUND', `${what} not found`)
  return id.data
}

export function pathDay(req: Request): string {
  const day = dateOnly.safeParse(req.params.day)
  if (!day.success) throw new ApiError('INVALID_INPUT', 'Use a date like 2026-12-29')
  return day.data
}
