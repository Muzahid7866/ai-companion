import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { createPool } from '../src/db/pool.ts'

/** TEST_DATABASE_URL, or DATABASE_URL with companion_dev swapped for companion_test. */
function testDatabaseUrl(): URL {
  const { TEST_DATABASE_URL, DATABASE_URL } = process.env
  if (TEST_DATABASE_URL) return new URL(TEST_DATABASE_URL)
  if (!DATABASE_URL) throw new Error('Copy api/.env.example to api/.env before running the tests')
  const url = new URL(DATABASE_URL)
  url.pathname = url.pathname.replace(/_dev$/, '') + '_test'
  return url
}

/** Creates the test database if needed, empties it and applies the real migrations. */
export async function openTestDatabase(): Promise<pg.Pool> {
  const url = testDatabaseUrl()
  const name = url.pathname.slice(1)
  if (!/^\w+_test$/.test(name)) throw new Error('The test database name must end in _test')

  const adminUrl = new URL(url)
  adminUrl.pathname = '/postgres'
  const admin = new pg.Client({ connectionString: adminUrl.href })
  await admin.connect()
  try {
    const { rowCount } = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [name])
    if (!rowCount) await admin.query(`CREATE DATABASE ${admin.escapeIdentifier(name)}`)
  } finally {
    await admin.end()
  }

  const script = fileURLToPath(new URL('../../db/scripts/reset-dev.mjs', import.meta.url))
  const reset = spawnSync(process.execPath, [script], {
    env: { ...process.env, DATABASE_URL: url.href },
    encoding: 'utf8',
  })
  if (reset.status !== 0) throw new Error(`Test database reset failed. Run npm ci in db/.\n${reset.stderr}`)
  return createPool(url.href)
}
