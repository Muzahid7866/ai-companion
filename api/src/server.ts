import { createApp } from './app.ts'
import { loadEnv, type Env } from './config/env.ts'
import { createPool } from './db/pool.ts'
import { deleteAllExpiredSessions } from './db/sessions.ts'
import { logError } from './lib/log.ts'
import { selectAiProvider } from './providers/ai/index.ts'
import { selectSpeechProvider } from './providers/speech/index.ts'

function readEnv(): Env {
  try {
    return loadEnv(process.env)
  } catch (error) {
    console.error((error as Error).message)
    process.exit(1)
  }
}

const env = readEnv()
const pool = createPool(env.DATABASE_URL)
const server = createApp(pool, env, {
  ai: selectAiProvider(env),
  speech: selectSpeechProvider(env.SPEECH_PROVIDER),
  limits: { chatCalls: env.DAILY_CHAT_LIMIT_PER_USER, voiceSeconds: env.DAILY_VOICE_SECONDS_PER_USER },
}).listen(env.PORT, env.HOST, error => {
  if (error) {
    logError('Could not start the server', error)
    process.exit(1)
  }
  console.info(`API listening on http://${env.HOST}:${env.PORT}/v1`)
})

const cleanUp = () => deleteAllExpiredSessions(pool)
  .catch(error => logError('Could not remove expired sessions', error))
void cleanUp()
const cleaner = setInterval(cleanUp, 60 * 60_000)

function shutdown(): void {
  clearInterval(cleaner)
  server.close(() => void pool.end())
}
process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
