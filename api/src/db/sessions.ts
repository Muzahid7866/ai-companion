import type { Pool, PoolClient } from 'pg'

type Db = Pool | PoolClient
export type SessionRow = { id: string; createdAt: Date; expiresAt: Date; current: boolean }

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

/** Newest first, without expired ones. The digest itself never leaves the database layer. */
export async function listSessions(db: Db, ownerId: string, currentDigest: Buffer): Promise<SessionRow[]> {
  const { rows } = await db.query<SessionRow>(
    `SELECT id, created_at AS "createdAt", expires_at AS "expiresAt", token_digest = $2 AS current
     FROM sessions WHERE owner_id = $1 AND expires_at > now() ORDER BY created_at DESC, id`,
    [ownerId, currentDigest],
  )
  return rows
}

export async function deleteSessionById(db: Db, ownerId: string, id: string): Promise<boolean> {
  const { rowCount } = await db.query('DELETE FROM sessions WHERE id = $1 AND owner_id = $2', [id, ownerId])
  return rowCount === 1
}

export async function deleteOtherSessions(db: Db, ownerId: string, currentDigest: Buffer): Promise<void> {
  await db.query('DELETE FROM sessions WHERE owner_id = $1 AND token_digest <> $2', [ownerId, currentDigest])
}

export async function deleteExpiredSessions(db: Db, ownerId: string): Promise<void> {
  await db.query('DELETE FROM sessions WHERE owner_id = $1 AND expires_at <= now()', [ownerId])
}

export async function deleteAllExpiredSessions(db: Db): Promise<void> {
  await db.query('DELETE FROM sessions WHERE expires_at <= now()')
}
