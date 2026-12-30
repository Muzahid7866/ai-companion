import type { Pool, PoolClient } from 'pg'

type Db = Pool | PoolClient
/** day is the user's local calendar date, YYYY-MM-DD. */
export type FocusSession = { id: string; day: string; minutes: number; createdAt: string }

type Row = Omit<FocusSession, 'createdAt'> & { createdAt: Date }
const COLUMNS = 'id, day::text, minutes, created_at AS "createdAt"'
const toSession = (row: Row): FocusSession => ({ ...row, createdAt: row.createdAt.toISOString() })

export async function insertFocus(db: Db, ownerId: string, day: string, minutes: number): Promise<FocusSession> {
  const { rows } = await db.query<Row>(
    `INSERT INTO focus_sessions (owner_id, day, minutes) VALUES ($1, $2, $3) RETURNING ${COLUMNS}`, [ownerId, day, minutes])
  return toSession(rows[0]!)
}

/** Newest first. */
export async function listFocus(db: Db, ownerId: string, from: string, to: string): Promise<FocusSession[]> {
  const { rows } = await db.query<Row>(
    `SELECT ${COLUMNS} FROM focus_sessions f WHERE owner_id = $1 AND f.day BETWEEN $2 AND $3
     ORDER BY f.day DESC, f.created_at DESC, id`,
    [ownerId, from, to],
  )
  return rows.map(toSession)
}

export type FocusDay = { day: string; minutes: number; sessions: number }

/** Days with focus time up to and including the given one, newest first. */
export async function listFocusDays(db: Db, ownerId: string, to: string): Promise<FocusDay[]> {
  const { rows } = await db.query<FocusDay>(
    `SELECT f.day::text, sum(minutes)::int AS minutes, count(*)::int AS sessions
     FROM focus_sessions f WHERE owner_id = $1 AND f.day <= $2 GROUP BY f.day ORDER BY f.day DESC`,
    [ownerId, to],
  )
  return rows
}

export async function focusMinutesOn(db: Db, ownerId: string, day: string): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    'SELECT coalesce(sum(minutes), 0)::int AS n FROM focus_sessions WHERE owner_id = $1 AND day = $2', [ownerId, day])
  return rows[0]!.n
}

export async function deleteFocus(db: Db, ownerId: string, id: string): Promise<boolean> {
  const { rowCount } = await db.query('DELETE FROM focus_sessions WHERE id = $1 AND owner_id = $2', [id, ownerId])
  return rowCount === 1
}
