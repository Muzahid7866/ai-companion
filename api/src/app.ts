import express, { type Express } from 'express'
import type { Pool } from 'pg'
import type { Env } from './config/env.ts'
import { handleErrors, notFound } from './middleware/errors.ts'
import { AttemptLimiter } from './middleware/rateLimit.ts'
import { authRoutes } from './routes/auth.ts'
import { createAuthService } from './services/auth.ts'

type AppConfig = Pick<Env, 'SESSION_TTL_HOURS' | 'LOGIN_MAX_ATTEMPTS' | 'LOGIN_WINDOW_MINUTES'>

export function createApp(pool: Pool, config: AppConfig): Express {
  const auth = createAuthService(pool, config.SESSION_TTL_HOURS)
  const loginLimiter = new AttemptLimiter({
    maxAttempts: config.LOGIN_MAX_ATTEMPTS,
    windowMs: config.LOGIN_WINDOW_MINUTES * 60_000,
  })

  const app = express()
  app.disable('x-powered-by')
  app.disable('etag')
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.use('/v1', authRoutes(auth, loginLimiter))
  app.use(notFound)
  app.use(handleErrors)
  return app
}
