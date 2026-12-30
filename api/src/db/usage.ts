import type { Pool, PoolClient } from 'pg'

type Db = Pool | PoolClient
export type UsageLimits = { chatCalls: number; voiceSeconds: number }

/**
 * Adds one AI call and the voice seconds to the owner's UTC day, in one statement so parallel
 * requests cannot slip past a limit. Returns the day counted, or undefined when over a limit.
 */
export async function takeUsage(
  db: Db, ownerId: string, voiceSeconds: number, limits: UsageLimits,
): Promise<string | undefined> {
  const { rows } = await db.query<{ day: string }>(
    `INSERT INTO usage_daily AS used (owner_id, day, chat_calls, voice_seconds)
     SELECT $1::uuid, (now() AT TIME ZONE 'UTC')::date, 1, $2::int
     WHERE $3::int >= 1 AND $2::int <= $4::int
     ON CONFLICT (owner_id, day) DO UPDATE
       SET chat_calls = used.chat_calls + 1, voice_seconds = used.voice_seconds + excluded.voice_seconds
       WHERE used.chat_calls < $3::int
         AND (excluded.voice_seconds = 0 OR used.voice_seconds + excluded.voice_seconds <= $4::int)
     RETURNING day::text`,
    [ownerId, voiceSeconds, limits.chatCalls, limits.voiceSeconds],
  )
  return rows[0]?.day
}

/** Today's counts, and when the UTC day ends. */
export async function findUsageToday(
  db: Db, ownerId: string,
): Promise<{ chatCalls: number; voiceSeconds: number; resetsAt: Date }> {
  const { rows } = await db.query<{ chatCalls: number; voiceSeconds: number; resetsAt: Date }>(
    `SELECT coalesce(max(chat_calls), 0) AS "chatCalls", coalesce(max(voice_seconds), 0) AS "voiceSeconds",
       date_trunc('day', now(), 'UTC') + interval '24 hours' AS "resetsAt"
     FROM usage_daily WHERE owner_id = $1 AND day = (now() AT TIME ZONE 'UTC')::date`,
    [ownerId],
  )
  return rows[0]!
}

export async function refundUsage(db: Db, ownerId: string, day: string, voiceSeconds: number): Promise<void> {
  await db.query(
    `UPDATE usage_daily SET chat_calls = greatest(chat_calls - 1, 0), voice_seconds = greatest(voice_seconds - $3, 0)
     WHERE owner_id = $1 AND day = $2`,
    [ownerId, day, voiceSeconds],
  )
}
