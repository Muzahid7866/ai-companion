import type { Pool, PoolClient } from 'pg'

export type Details = { name: string; phone: string; city: string; language: 'English' | 'Hindi' | 'Hinglish' }
export type ProfileRow = Details & { id: string; email: string; createdAt: Date }

const columns = 'id, email, name, phone, city, language, created_at AS "createdAt"'

export async function findProfile(db: Pool | PoolClient, ownerId: string): Promise<ProfileRow | undefined> {
  const { rows } = await db.query<ProfileRow>(`SELECT ${columns} FROM users WHERE id = $1`, [ownerId])
  return rows[0]
}

export async function updateProfile(pool: Pool, ownerId: string, details: Details): Promise<ProfileRow | undefined> {
  const { name, phone, city, language } = details
  const { rows } = await pool.query<ProfileRow>(
    `UPDATE users SET name = $2, phone = $3, city = $4, language = $5 WHERE id = $1 RETURNING ${columns}`,
    [ownerId, name, phone, city, language],
  )
  return rows[0]
}
