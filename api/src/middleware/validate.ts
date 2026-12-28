import express, { type RequestHandler, type Response } from 'express'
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

/** Express 5 makes req.query read-only, so the validated query goes in res.locals. */
export function validateQuery(schema: ZodType): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req.query)
    if (!result.success) throw new ApiError('INVALID_INPUT', 'Check the query parameters')
    res.locals.query = result.data
    next()
  }
}

export function validatedQuery<T>(res: Response): T {
  if (res.locals.query === undefined) throw new Error('Route is missing validateQuery')
  return res.locals.query as T
}
