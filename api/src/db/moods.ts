import type { Pool, PoolClient } from 'pg'

type Db = Pool | PoolClient
/** day is the user's local calendar date, YYYY-MM-DD. */
export type Mood = { day: string; mood: number; note: string; updatedAt: string }

type Row = Omit<Mood, 'updatedAt'> & { updatedAt: Date }
const COLUMNS = 'day::text, mood, note, updated_at AS "updatedAt"'
const toMood = (row: Row): Mood => ({ ...row, updatedAt: row.updatedAt.toISOString() })

export async function saveMood(db: Db, ownerId: string, day: string, mood: number, note: string): Promise<Mood> {
  const { rows } = await db.query<Row>(
    `INSERT INTO moods (owner_id, day, mood, note) VALUES ($1, $2, $3, $4)
     ON CONFLICT (owner_id, day) DO UPDATE SET mood = excluded.mood, note = excluded.note, updated_at = now()
     RETURNING ${COLUMNS}`,
    [ownerId, day, mood, note],
  )
  return toMood(rows[0]!)
}

/** Newest day first. */
export async function listMoods(db: Db, ownerId: string, from: string, to: string): Promise<Mood[]> {
  const { rows } = await db.query<Row>(
    `SELECT ${COLUMNS} FROM moods WHERE owner_id = $1 AND moods.day BETWEEN $2 AND $3 ORDER BY moods.day DESC`,
    [ownerId, from, to],
  )
  return rows.map(toMood)
}

/** Days up to and including the given one, newest first. */
export async function listMoodDays(db: Db, ownerId: string, to: string): Promise<Array<{ day: string; mood: number }>> {
  const { rows } = await db.query<{ day: string; mood: number }>(
    'SELECT day::text, mood FROM moods WHERE owner_id = $1 AND moods.day <= $2 ORDER BY moods.day DESC',
    [ownerId, to],
  )
  return rows
}

export async function deleteMood(db: Db, ownerId: string, day: string): Promise<boolean> {
  const { rowCount } = await db.query('DELETE FROM moods WHERE owner_id = $1 AND day = $2', [ownerId, day])
  return rowCount === 1
}
