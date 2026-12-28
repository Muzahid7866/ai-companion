import { createApp } from './app.ts'
import { loadEnv, type Env } from './config/env.ts'
import { createPool } from './db/pool.ts'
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
  ai: selectAiProvider(env.AI_PROVIDER),
  speech: selectSpeechProvider(env.SPEECH_PROVIDER),
  providerDailyLimit: env.PROVIDER_DAILY_LIMIT,
}).listen(env.PORT, env.HOST, error => {
  if (error) {
    logError('Could not start the server', error)
    process.exit(1)
  }
  console.info(`API listening on http://${env.HOST}:${env.PORT}/v1`)
})

function shutdown(): void {
  server.close(() => void pool.end())
}
process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
