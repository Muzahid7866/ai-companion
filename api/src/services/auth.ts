import type { Pool, PoolClient } from 'pg'
import { transaction } from '../db/pool.ts'
import { deleteExpiredSessions, deleteSession, findSessionOwner, insertSession } from '../db/sessions.ts'
import { deleteUser, findUserByEmail, findUserById, insertUser } from '../db/users.ts'
import { ApiError } from '../lib/errors.ts'
import { hashPassword, verifyPassword } from '../lib/password.ts'
import { createToken, digestToken } from '../lib/tokens.ts'

export type SessionResponse = { token: string; expiresAt: string }
export type CurrentSession = { ownerId: string; digest: Buffer }
export type AuthService = ReturnType<typeof createAuthService>

export function createAuthService(pool: Pool, ttlHours: number) {
  async function openSession(db: Pool | PoolClient, ownerId: string): Promise<SessionResponse> {
    const token = createToken()
    const expiresAt = await insertSession(db, digestToken(token), ownerId, ttlHours)
    return { token, expiresAt: expiresAt.toISOString() }
  }

  return {
    async register(email: string, password: string): Promise<SessionResponse> {
      const passwordHash = await hashPassword(password)
      return transaction(pool, async client => {
        const ownerId = await insertUser(client, email, passwordHash)
        if (!ownerId) throw new ApiError('EMAIL_TAKEN', 'This email is already registered')
        return openSession(client, ownerId)
      })
    },

    async login(email: string, password: string): Promise<SessionResponse> {
      const user = await findUserByEmail(pool, email)
      const matches = await verifyPassword(user?.passwordHash, password)
      if (!user || !matches) throw new ApiError('UNAUTHORIZED', 'Email or password is incorrect')
      await deleteExpiredSessions(pool, user.id)
      return openSession(pool, user.id)
    },

    async authenticate(token: string): Promise<CurrentSession | undefined> {
      const digest = digestToken(token)
      const ownerId = await findSessionOwner(pool, digest)
      return ownerId ? { ownerId, digest } : undefined
    },

    async logout(session: CurrentSession): Promise<void> {
      await deleteSession(pool, session.digest)
    },

    async deleteAccount(session: CurrentSession, password: string): Promise<void> {
      const user = await findUserById(pool, session.ownerId)
      if (!await verifyPassword(user?.passwordHash, password))
        throw new ApiError('WRONG_PASSWORD', 'Password is incorrect')
      await deleteUser(pool, session.ownerId)
    },
  }
}
