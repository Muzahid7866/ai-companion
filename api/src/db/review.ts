import type { Pool } from 'pg'

export type Period = {
  /** One decimal, null without check-ins. */
  moodAverage: number | null
  checkIns: number
  habitsDone: number
  focusMinutes: number
  goalsDone: number
  notesSaved: number
  messagesSent: number
}

/** Counts from one day to another, both included. offset is the user's minutes ahead of UTC, for stored times. */
export async function findPeriod(pool: Pool, ownerId: string, from: string, to: string, offset: number): Promise<Period> {
  const start = new Date(Date.parse(from) - offset * 60_000)
  const end = new Date(Date.parse(to) + 86_400_000 - offset * 60_000)
  const { rows } = await pool.query<Period>(
    `SELECT
       (SELECT round(avg(mood), 1)::float8 FROM moods WHERE owner_id = $1 AND day BETWEEN $2 AND $3) AS "moodAverage",
       (SELECT count(*)::int FROM moods WHERE owner_id = $1 AND day BETWEEN $2 AND $3) AS "checkIns",
       (SELECT count(*)::int FROM habit_days JOIN habits ON habits.id = habit_id
        WHERE owner_id = $1 AND day BETWEEN $2 AND $3) AS "habitsDone",
       (SELECT coalesce(sum(minutes), 0)::int FROM focus_sessions
        WHERE owner_id = $1 AND day BETWEEN $2 AND $3) AS "focusMinutes",
       (SELECT count(*)::int FROM goals WHERE owner_id = $1 AND completed_at >= $4 AND completed_at < $5) AS "goalsDone",
       (SELECT count(*)::int FROM memories WHERE owner_id = $1 AND created_at >= $4 AND created_at < $5) AS "notesSaved",
       (SELECT count(*)::int FROM messages
        WHERE owner_id = $1 AND role = 'user' AND created_at >= $4 AND created_at < $5) AS "messagesSent"`,
    [ownerId, from, to, start, end],
  )
  return rows[0]!
}
