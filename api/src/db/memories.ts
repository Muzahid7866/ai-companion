import type { Pool, PoolClient } from 'pg'

type Db = Pool | PoolClient
export type Note = { id: string; text: string; createdAt: string }

type Row = { id: string; text: string; createdAt: Date }
const COLUMNS = 'id, body AS text, created_at AS "createdAt"'
const toNote = (row: Row): Note => ({ ...row, createdAt: row.createdAt.toISOString() })

/** The note's text, or undefined when it does not exist or belongs to someone else. */
export async function findMemoryText(db: Db, ownerId: string, id: string): Promise<string | undefined> {
  const { rows } = await db.query<{ text: string }>(
    'SELECT body AS text FROM memories WHERE id = $1 AND owner_id = $2',
    [id, ownerId],
  )
  return rows[0]?.text
}

export async function insertMemory(db: Db, ownerId: string, text: string): Promise<Note> {
  const { rows } = await db.query<Row>(
    `INSERT INTO memories (owner_id, body) VALUES ($1, $2) RETURNING ${COLUMNS}`,
    [ownerId, text],
  )
  return toNote(rows[0]!)
}

/**
 * Newest first. A search matches a literal, case-insensitive substring:
 * strpos treats %, _ and \ as ordinary characters, unlike LIKE.
 */
export async function listMemories(db: Db, ownerId: string, search?: string): Promise<Note[]> {
  const { rows } = search === undefined
    ? await db.query<Row>(
      `SELECT ${COLUMNS} FROM memories WHERE owner_id = $1 ORDER BY created_at DESC, id`,
      [ownerId])
    : await db.query<Row>(
      `SELECT ${COLUMNS} FROM memories WHERE owner_id = $1 AND strpos(lower(body), lower($2)) > 0
       ORDER BY created_at DESC, id`,
      [ownerId, search])
  return rows.map(toNote)
}

/** Returns false when the note does not exist or belongs to someone else. */
export async function deleteMemory(db: Db, ownerId: string, id: string): Promise<boolean> {
  const { rowCount } = await db.query('DELETE FROM memories WHERE id = $1 AND owner_id = $2', [id, ownerId])
  return rowCount === 1
}
