import type { ErrorRequestHandler, RequestHandler } from 'express'
import { ApiError } from '../lib/errors.ts'
import { logError } from '../lib/log.ts'

export const notFound: RequestHandler = () => {
  throw new ApiError('NOT_FOUND', 'Not found')
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  // Errors raised by Express and its body parser carry an HTTP status.
  const status = error instanceof Error && 'status' in error ? Number(error.status) : 500
  if (status === 413) return new ApiError('TOO_LARGE', 'Request is too large')
  if (status >= 400 && status < 500) return new ApiError('INVALID_INPUT', 'Request could not be read')
  // Contract 0.1 has no code for an internal failure. 503 is its only 5xx pair.
  return new ApiError('PROVIDER_DOWN', 'Service is temporarily unavailable')
}

export const handleErrors: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error)
  const { status, code, message } = toApiError(error)
  if (!(error instanceof ApiError) && status >= 500) logError(`${req.method} request failed`, error)
  res.status(status).json({ error: { code, message } })
}
