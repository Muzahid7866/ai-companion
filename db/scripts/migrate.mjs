import { readdir, readFile } from 'node:fs/promises'
import { run } from './connection.mjs'

const directory = new URL('../migrations/', import.meta.url)
const LOCK_ID = 727001

/**
 * The runner owns the transaction, so a file's own outer BEGIN/COMMIT is removed.
 * Otherwise that COMMIT would land before the migration name is recorded.
 */
function unwrap(name, sql) {
  const body = sql.replace(/^\s*BEGIN;([\s\S]*)COMMIT;\s*$/i, '$1')
  if (/^\s*(BEGIN|COMMIT|ROLLBACK|START)(\s+(TRANSACTION|WORK))?\s*;/im.test(body))
    throw new Error(`${name}: only one outer BEGIN/COMMIT pair is allowed`)
  return body
}

export async function migrate(client) {
  // Held until the connection closes, so two runners cannot overlap.
  await client.query('SELECT pg_advisory_lock($1)', [LOCK_ID])
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
  )`)
  const { rows } = await client.query('SELECT name FROM schema_migrations')
  const applied = new Set(rows.map(row => row.name))
  const pending = (await readdir(directory))
    .filter(name => name.endsWith('.sql') && !applied.has(name))
    .sort()

  for (const name of pending) {
    const sql = unwrap(name, await readFile(new URL(name, directory), 'utf8'))
    await client.query('BEGIN')
    try {
      await client.query(sql)
      await client.query('INSERT INTO schema_migrations(name) VALUES ($1)', [name])
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK')
      throw new Error(`${name}: ${error.message}`, { cause: error })
    }
    console.info(`Applied ${name}`)
  }
  if (!pending.length) console.info('No pending migrations')
}

if (import.meta.main) await run(migrate)
