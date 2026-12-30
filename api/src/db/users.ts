import type { Pool, PoolClient } from 'pg'
import { ApiError } from '../lib/errors.ts'

type Db = Pool | PoolClient
export type User = { id: string; passwordHash: string }

/** Returns the new id, or undefined when the email is already registered. */
export async function insertUser(db: Db, email: string, passwordHash: string): Promise<string | undefined> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO users (email, password_hash) VALUES ($1, $2)
     ON CONFLICT (email) DO NOTHING RETURNING id`,
    [email, passwordHash],
  )
  return rows[0]?.id
}

export async function findUserByEmail(db: Db, email: string): Promise<User | undefined> {
  const { rows } = await db.query<User>(
    'SELECT id, password_hash AS "passwordHash" FROM users WHERE email = $1',
    [email],
  )
  return rows[0]
}

export async function findUserById(db: Db, id: string): Promise<User | undefined> {
  const { rows } = await db.query<User>(
    'SELECT id, password_hash AS "passwordHash" FROM users WHERE id = $1',
    [id],
  )
  return rows[0]
}

/** Only while the old hash is still current, so two changes at once cannot both succeed. */
export async function updatePassword(db: Db, id: string, oldHash: string, newHash: string): Promise<boolean> {
  const { rowCount } = await db.query(
    'UPDATE users SET password_hash = $3 WHERE id = $1 AND password_hash = $2', [id, oldHash, newHash])
  return rowCount === 1
}

/** Everything the user owns goes with the user through ON DELETE CASCADE. */
export async function deleteUser(db: Db, id: string): Promise<void> {
  await db.query('DELETE FROM users WHERE id = $1', [id])
}

/** Held until the transaction ends, so parallel requests cannot both take the last place under a limit. */
export async function lockOwner(client: PoolClient, ownerId: string): Promise<void> {
  const { rowCount } = await client.query('SELECT 1 FROM users WHERE id = $1 FOR NO KEY UPDATE', [ownerId])
  if (!rowCount) throw new ApiError('UNAUTHORIZED', 'Sign in again')
}
