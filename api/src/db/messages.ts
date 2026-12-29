import type { Pool, PoolClient } from 'pg'
import type { Persona } from '../providers/ai/port.ts'

type Db = Pool | PoolClient
export type Role = 'user' | 'assistant'
export type Feedback = 'up' | 'down' | null
export type Message = { id: string; role: Role; text: string; createdAt: string; starred: boolean; feedback: Feedback }
export type FoundMessage = Message & { persona: Persona }
export type MessageSearch = { q?: string | undefined; starred?: true | undefined; persona?: Persona | undefined }
/** A missing field stays as it is. A null feedback removes it. */
export type MessageChange = { starred?: boolean | undefined; feedback?: Feedback | undefined }

type Row = Omit<Message, 'createdAt'> & { createdAt: Date }
const COLUMNS = 'id, role, body AS text, created_at AS "createdAt", starred, feedback'
const toMessage = <T extends Row>(row: T) => ({ ...row, createdAt: row.createdAt.toISOString() })

/** The owner's latest messages for one persona, oldest first; with beforeSeq, the latest ones before it. */
export async function latestMessages(
  db: Db, ownerId: string, persona: Persona, limit: number, beforeSeq?: string,
): Promise<Message[]> {
  const { rows } = await db.query<Row>(
    `SELECT id, role, text, "createdAt", starred, feedback FROM (
       SELECT seq, ${COLUMNS} FROM messages
       WHERE owner_id = $1 AND persona = $2 AND ($4::bigint IS NULL OR seq < $4)
       ORDER BY seq DESC LIMIT $3
     ) AS latest ORDER BY seq`,
    [ownerId, persona, limit, beforeSeq ?? null],
  )
  return rows.map(toMessage)
}

/** The message's place in the order, as text because it is a bigint. */
export async function findMessageSeq(db: Db, ownerId: string, persona: Persona, id: string): Promise<string | undefined> {
  const { rows } = await db.query<{ seq: string }>(
    'SELECT seq FROM messages WHERE id = $1 AND owner_id = $2 AND persona = $3', [id, ownerId, persona])
  return rows[0]?.seq
}

/** Every message of the owner, oldest first. */
export async function allMessages(db: Db, ownerId: string): Promise<FoundMessage[]> {
  const { rows } = await db.query<Row & { persona: Persona }>(
    `SELECT ${COLUMNS}, persona FROM messages WHERE owner_id = $1 ORDER BY seq`, [ownerId])
  return rows.map(toMessage)
}

/** Newest first. Like note search, q is a literal, case-insensitive substring. */
export async function searchMessages(
  db: Db, ownerId: string, { q, starred, persona }: MessageSearch, limit: number,
): Promise<FoundMessage[]> {
  const { rows } = await db.query<Row & { persona: Persona }>(
    `SELECT ${COLUMNS}, persona FROM messages
     WHERE owner_id = $1 AND ($2::text IS NULL OR strpos(lower(body), lower($2)) > 0)
       AND ($3::boolean IS NULL OR starred) AND ($4::text IS NULL OR persona = $4)
     ORDER BY seq DESC LIMIT $5`,
    [ownerId, q ?? null, starred ?? null, persona ?? null, limit],
  )
  return rows.map(toMessage)
}

/** 'not-a-reply' when feedback is set on the user's own message; undefined when there is no such message. */
export async function updateMessage(
  db: Db, ownerId: string, id: string, { starred, feedback }: MessageChange,
): Promise<Message | 'not-a-reply' | undefined> {
  const { rows } = await db.query<Row>(
    `UPDATE messages SET starred = coalesce($3, starred), feedback = CASE WHEN $4 THEN $5 ELSE feedback END
     WHERE id = $1 AND owner_id = $2 AND ($5::text IS NULL OR role = 'assistant') RETURNING ${COLUMNS}`,
    [id, ownerId, starred ?? null, feedback !== undefined, feedback ?? null],
  )
  if (rows[0]) return toMessage(rows[0])
  const { rowCount } = await db.query('SELECT 1 FROM messages WHERE id = $1 AND owner_id = $2', [id, ownerId])
  return rowCount ? 'not-a-reply' : undefined
}

/** Returns false when the message does not exist or belongs to someone else. */
export async function deleteMessage(db: Db, ownerId: string, id: string): Promise<boolean> {
  const { rowCount } = await db.query('DELETE FROM messages WHERE id = $1 AND owner_id = $2', [id, ownerId])
  return rowCount === 1
}

export async function insertMessage(db: Db, ownerId: string, persona: Persona, role: Role, text: string): Promise<Message> {
  const { rows } = await db.query<Row>(
    `INSERT INTO messages (owner_id, persona, role, body) VALUES ($1, $2, $3, $4) RETURNING ${COLUMNS}`,
    [ownerId, persona, role, text],
  )
  return toMessage(rows[0]!)
}

export async function deleteMessages(db: Db, ownerId: string, persona: Persona): Promise<void> {
  await db.query('DELETE FROM messages WHERE owner_id = $1 AND persona = $2', [ownerId, persona])
}
