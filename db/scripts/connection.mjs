import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

/** Uses DATABASE_URL when it is set, otherwise the POSTGRES_* values from db/.env. */
export function createClient() {
  const envFile = fileURLToPath(new URL('../.env', import.meta.url))
  if (existsSync(envFile)) process.loadEnvFile(envFile)

  const { DATABASE_URL, POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB } = process.env
  if (DATABASE_URL) return new pg.Client({ connectionString: DATABASE_URL })
  if (!POSTGRES_USER || !POSTGRES_PASSWORD || !POSTGRES_DB)
    throw new Error('Set DATABASE_URL, or copy db/.env.example to db/.env')
  return new pg.Client({
    host: '127.0.0.1',
    port: 5432,
    user: POSTGRES_USER,
    password: POSTGRES_PASSWORD,
    database: POSTGRES_DB,
  })
}

/** Runs the check before connecting, then the task. Any failure gives a non-zero exit code. */
export async function run(task, check = () => {}) {
  let client
  try {
    client = createClient()
    console.info(`Target: ${client.database} on ${client.host}:${client.port}`)
    check(client)
    await client.connect()
    await task(client)
  } catch (error) {
    console.error(`Failed: ${error.message || error.code}`)
    process.exitCode = 1
  } finally {
    await client?.end().catch(() => {})
  }
}
