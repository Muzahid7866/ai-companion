import type { Pool, PoolClient } from 'pg'
import type { Persona } from '../providers/ai/port.ts'

type Db = Pool | PoolClient
export type Role = 'user' | 'assistant'
export type Message = { id: string; role: Role; text: string; createdAt: string }

type Row = { id: string; role: Role; text: string; createdAt: Date }
const COLUMNS = 'id, role, body AS text, created_at AS "createdAt"'
const toMessage = (row: Row): Message => ({ ...row, createdAt: row.createdAt.toISOString() })

/** The owner's latest messages for one persona, oldest first. */
export async function latestMessages(db: Db, ownerId: string, persona: Persona, limit: number): Promise<Message[]> {
  const { rows } = await db.query<Row>(
    `SELECT id, role, text, "createdAt" FROM (
       SELECT seq, ${COLUMNS} FROM messages
       WHERE owner_id = $1 AND persona = $2
       ORDER BY seq DESC LIMIT $3
     ) AS latest ORDER BY seq`,
    [ownerId, persona, limit],
  )
  return rows.map(toMessage)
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
