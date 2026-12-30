import type { Pool, PoolClient } from 'pg'

type Db = Pool | PoolClient
export const HABIT_ICONS = ['star', 'water', 'walk', 'exercise', 'read', 'study', 'sleep', 'calm'] as const
export type HabitIcon = typeof HABIT_ICONS[number]
export type Habit = { id: string; title: string; icon: HabitIcon; createdAt: string }
/** days are the done days, newest first. */
export type HabitWithDays = Habit & { days: string[] }
export type NewHabit = { title: string; icon: HabitIcon }
export type HabitChange = { title?: string | undefined; icon?: HabitIcon | undefined }

type Row = Omit<Habit, 'createdAt'> & { createdAt: Date }
const COLUMNS = 'id, title, icon, created_at AS "createdAt"'
const toHabit = <T extends Row>(row: T) => ({ ...row, createdAt: row.createdAt.toISOString() })

/** Oldest habit first, with the done days up to and including `to`. */
export async function listHabits(db: Db, ownerId: string, to: string): Promise<HabitWithDays[]> {
  const { rows } = await db.query<Row & { days: string[] }>(
    `SELECT ${COLUMNS}, ARRAY(SELECT d.day::text FROM habit_days d
       WHERE d.habit_id = habits.id AND d.day <= $2 ORDER BY d.day DESC) AS days
     FROM habits WHERE owner_id = $1 ORDER BY habits.created_at, id`,
    [ownerId, to],
  )
  return rows.map(toHabit)
}

export async function countHabits(db: Db, ownerId: string): Promise<number> {
  const { rows } = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM habits WHERE owner_id = $1', [ownerId])
  return rows[0]!.n
}

export async function insertHabit(db: Db, ownerId: string, { title, icon }: NewHabit): Promise<Habit> {
  const { rows } = await db.query<Row>(
    `INSERT INTO habits (owner_id, title, icon) VALUES ($1, $2, $3) RETURNING ${COLUMNS}`, [ownerId, title, icon])
  return toHabit(rows[0]!)
}

/** Undefined when the habit does not exist or belongs to someone else. */
export async function updateHabit(db: Db, ownerId: string, id: string, { title, icon }: HabitChange): Promise<Habit | undefined> {
  const { rows } = await db.query<Row>(
    `UPDATE habits SET title = coalesce($3, title), icon = coalesce($4, icon)
     WHERE id = $1 AND owner_id = $2 RETURNING ${COLUMNS}`,
    [id, ownerId, title ?? null, icon ?? null],
  )
  return rows[0] && toHabit(rows[0])
}

export async function deleteHabit(db: Db, ownerId: string, id: string): Promise<boolean> {
  const { rowCount } = await db.query('DELETE FROM habits WHERE id = $1 AND owner_id = $2', [id, ownerId])
  return rowCount === 1
}

/** Marking a done day again changes nothing. False when the habit is not the owner's. */
export async function markHabitDay(db: Db, ownerId: string, id: string, day: string): Promise<boolean> {
  const { rowCount } = await db.query(
    `INSERT INTO habit_days (habit_id, day)
     SELECT id, $3 FROM habits WHERE id = $1 AND owner_id = $2 FOR KEY SHARE
     ON CONFLICT (habit_id, day) DO UPDATE SET day = excluded.day`,
    [id, ownerId, day],
  )
  return rowCount === 1
}

/** Clearing an open day changes nothing. False when the habit is not the owner's. */
export async function clearHabitDay(db: Db, ownerId: string, id: string, day: string): Promise<boolean> {
  const { rowCount } = await db.query(
    `WITH habit AS (SELECT id FROM habits WHERE id = $1 AND owner_id = $2),
       cleared AS (DELETE FROM habit_days USING habit WHERE habit_id = habit.id AND day = $3)
     SELECT 1 FROM habit`,
    [id, ownerId, day],
  )
  return rowCount === 1
}
