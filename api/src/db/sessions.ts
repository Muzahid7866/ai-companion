import type { Pool, PoolClient } from 'pg'

type Db = Pool | PoolClient

export async function insertSession(db: Db, digest: Buffer, ownerId: string, ttlHours: number): Promise<Date> {
  const { rows } = await db.query<{ expiresAt: Date }>(
    `INSERT INTO sessions (token_digest, owner_id, expires_at)
     VALUES ($1, $2, now() + make_interval(hours => $3))
     RETURNING expires_at AS "expiresAt"`,
    [digest, ownerId, ttlHours],
  )
  return rows[0]!.expiresAt
}

export async function findSessionOwner(db: Db, digest: Buffer): Promise<string | undefined> {
  const { rows } = await db.query<{ ownerId: string }>(
    'SELECT owner_id AS "ownerId" FROM sessions WHERE token_digest = $1 AND expires_at > now()',
    [digest],
  )
  return rows[0]?.ownerId
}

export async function deleteSession(db: Db, digest: Buffer): Promise<void> {
  await db.query('DELETE FROM sessions WHERE token_digest = $1', [digest])
}

export async function deleteExpiredSessions(db: Db, ownerId: string): Promise<void> {
  await db.query('DELETE FROM sessions WHERE owner_id = $1 AND expires_at <= now()', [ownerId])
}

export async function deleteAllExpiredSessions(db: Db): Promise<void> {
  await db.query('DELETE FROM sessions WHERE expires_at <= now()')
}
