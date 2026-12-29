import type { Pool, PoolClient } from 'pg'

type Db = Pool | PoolClient
export type Category = 'general' | 'personal' | 'work' | 'study' | 'home' | 'ideas'
export type Note = { id: string; text: string; createdAt: string; category: Category; pinned: boolean }
export type NewNote = { text: string; category?: Category | undefined; pinned?: boolean | undefined }
export type NoteChange = Partial<NewNote>

type Row = Omit<Note, 'createdAt'> & { createdAt: Date }
const COLUMNS = 'id, body AS text, created_at AS "createdAt", category, pinned'
const toNote = (row: Row): Note => ({ ...row, createdAt: row.createdAt.toISOString() })

/** The note's text, or undefined when it does not exist or belongs to someone else. */
export async function findMemoryText(db: Db, ownerId: string, id: string): Promise<string | undefined> {
  const { rows } = await db.query<{ text: string }>(
    'SELECT body AS text FROM memories WHERE id = $1 AND owner_id = $2',
    [id, ownerId],
  )
  return rows[0]?.text
}

export async function insertMemory(
  db: Db, ownerId: string, { text, category = 'general', pinned = false }: NewNote,
): Promise<Note> {
  const { rows } = await db.query<Row>(
    `INSERT INTO memories (owner_id, body, category, pinned) VALUES ($1, $2, $3, $4) RETURNING ${COLUMNS}`,
    [ownerId, text, category, pinned],
  )
  return toNote(rows[0]!)
}

/**
 * Pinned notes first, then newest first. A search matches a literal, case-insensitive substring:
 * strpos treats %, _ and \ as ordinary characters, unlike LIKE.
 */
export async function listMemories(db: Db, ownerId: string, search?: string, category?: Category): Promise<Note[]> {
  const { rows } = await db.query<Row>(
    `SELECT ${COLUMNS} FROM memories
     WHERE owner_id = $1 AND ($2::text IS NULL OR strpos(lower(body), lower($2)) > 0)
       AND ($3::text IS NULL OR category = $3)
     ORDER BY pinned DESC, created_at DESC, id`,
    [ownerId, search ?? null, category ?? null],
  )
  return rows.map(toNote)
}

/** Undefined when the note does not exist or belongs to someone else. */
export async function updateMemory(
  db: Db, ownerId: string, id: string, { text, category, pinned }: NoteChange,
): Promise<Note | undefined> {
  const { rows } = await db.query<Row>(
    `UPDATE memories SET body = coalesce($3, body), category = coalesce($4, category), pinned = coalesce($5, pinned)
     WHERE id = $1 AND owner_id = $2 RETURNING ${COLUMNS}`,
    [id, ownerId, text ?? null, category ?? null, pinned ?? null],
  )
  return rows[0] && toNote(rows[0])
}

/** Returns false when the note does not exist or belongs to someone else. */
export async function deleteMemory(db: Db, ownerId: string, id: string): Promise<boolean> {
  const { rowCount } = await db.query('DELETE FROM memories WHERE id = $1 AND owner_id = $2', [id, ownerId])
  return rowCount === 1
}
