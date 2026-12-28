import type { Pool, PoolClient } from 'pg'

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

/** Sessions, messages and memories go with the user through ON DELETE CASCADE. */
export async function deleteUser(db: Db, id: string): Promise<void> {
  await db.query('DELETE FROM users WHERE id = $1', [id])
}
