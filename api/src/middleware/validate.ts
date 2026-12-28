import express, { type RequestHandler } from 'express'
import type { ZodType } from 'zod'
import { ApiError } from '../lib/errors.ts'

const parseJson = express.json({ limit: '16kb' })

/** Parses the JSON body, then replaces it with the validated value. */
export function validateBody(schema: ZodType): RequestHandler[] {
  return [parseJson, (req, _res, next) => {
    const result = schema.safeParse(req.body)
    if (!result.success) throw new ApiError('INVALID_INPUT', 'Check the submitted fields')
    req.body = result.data
    next()
  }]
}

export const rejectBody: RequestHandler = (req, _res, next) => {
  const { 'content-length': length, 'transfer-encoding': encoding } = req.headers
  if (encoding !== undefined || Number(length ?? 0) > 0)
    throw new ApiError('INVALID_INPUT', 'This request takes no body')
  next()
}
