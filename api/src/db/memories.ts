import type { Pool, PoolClient } from 'pg'

type Db = Pool | PoolClient

/** The note's text, or undefined when it does not exist or belongs to someone else. */
export async function findMemoryText(db: Db, ownerId: string, id: string): Promise<string | undefined> {
  const { rows } = await db.query<{ text: string }>(
    'SELECT body AS text FROM memories WHERE id = $1 AND owner_id = $2',
    [id, ownerId],
  )
  return rows[0]?.text
}
