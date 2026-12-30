import express, { type Express } from 'express'
import type { Pool } from 'pg'
import type { Env } from './config/env.ts'
import type { UsageLimits } from './db/usage.ts'
import { handleErrors, notFound } from './middleware/errors.ts'
import { AttemptLimiter } from './middleware/rateLimit.ts'
import { mockAiProvider } from './providers/ai/mock.ts'
import type { AiProvider } from './providers/ai/port.ts'
import { mockSpeechProvider } from './providers/speech/mock.ts'
import type { SpeechProvider } from './providers/speech/port.ts'
import { accountRoutes } from './routes/account.ts'
import { authRoutes } from './routes/auth.ts'
import { chatRoutes } from './routes/chat.ts'
import { focusRoutes } from './routes/focus.ts'
import { goalRoutes } from './routes/goals.ts'
import { habitRoutes } from './routes/habits.ts'
import { memoryRoutes } from './routes/memories.ts'
import { moodRoutes } from './routes/moods.ts'
import { profileRoutes } from './routes/profile.ts'
import { reviewRoutes } from './routes/review.ts'
import { createAccountService } from './services/account.ts'
import { createAuthService } from './services/auth.ts'
import { createChatService } from './services/chat.ts'
import { createFocusService } from './services/focus.ts'
import { createGoalService } from './services/goals.ts'
import { createHabitService } from './services/habits.ts'
import { createMemoryService } from './services/memories.ts'
import { createMoodService } from './services/moods.ts'
import { createProfileService } from './services/profile.ts'
import { createReviewService } from './services/review.ts'

type AppConfig = Pick<Env, 'SESSION_TTL_HOURS' | 'LOGIN_MAX_ATTEMPTS' | 'LOGIN_WINDOW_MINUTES'>

type Dependencies = {
  ai?: AiProvider
  speech?: SpeechProvider
  /** For all provider work in one request. Defaults to 15 seconds. */
  providerTimeoutMs?: number
  /** Per user per UTC day. Defaults to 100 AI calls and 300 voice seconds. */
  limits?: UsageLimits
}

export function createApp(pool: Pool, config: AppConfig, deps: Dependencies = {}): Express {
  const { ai = mockAiProvider, speech = mockSpeechProvider, providerTimeoutMs, limits = { chatCalls: 100, voiceSeconds: 300 } } = deps
  const auth = createAuthService(pool, config.SESSION_TTL_HOURS)
  const chat = createChatService(pool, {
    ai, speech, limits,
    ...(providerTimeoutMs === undefined ? {} : { timeoutMs: providerTimeoutMs }),
  })
  const attempts = { maxAttempts: config.LOGIN_MAX_ATTEMPTS, windowMs: config.LOGIN_WINDOW_MINUTES * 60_000 }

  const app = express()
  app.disable('x-powered-by')
  app.disable('etag')
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.use('/v1', authRoutes(auth, new AttemptLimiter(attempts), new AttemptLimiter(attempts)))
  app.use('/v1', accountRoutes(auth, createAccountService(pool, limits)))
  app.use('/v1', profileRoutes(auth, createProfileService(pool)))
  app.use('/v1', chatRoutes(auth, chat))
  app.use('/v1', memoryRoutes(auth, createMemoryService(pool)))
  app.use('/v1', moodRoutes(auth, createMoodService(pool)))
  app.use('/v1', goalRoutes(auth, createGoalService(pool)))
  app.use('/v1', habitRoutes(auth, createHabitService(pool)))
  app.use('/v1', focusRoutes(auth, createFocusService(pool)))
  app.use('/v1', reviewRoutes(auth, createReviewService(pool)))
  app.use(notFound)
  app.use(handleErrors)
  return app
}
