import type { RequestHandler, Response } from 'express'
import { ApiError } from '../lib/errors.ts'
import type { AuthService, CurrentSession } from '../services/auth.ts'

export function requireSession(auth: AuthService): RequestHandler {
  return async (req, res, next) => {
    // 32 random bytes in base64url are always 43 characters.
    const token = /^Bearer ([\w-]{43})$/i.exec(req.headers.authorization ?? '')?.[1]
    const session = token ? await auth.authenticate(token) : undefined
    if (!session) throw new ApiError('UNAUTHORIZED', 'Sign in again')
    res.locals.session = session
    next()
  }
}

/** The only source of the owner id. Request bodies never supply it. */
export function currentSession(res: Response): CurrentSession {
  const session = res.locals.session as CurrentSession | undefined
  if (!session) throw new Error('Route is missing requireSession')
  return session
}
