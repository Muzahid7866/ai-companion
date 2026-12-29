import type { Pool, PoolClient } from 'pg'
import { transaction } from '../db/pool.ts'
import {
  deleteExpiredSessions, deleteOtherSessions, deleteSession, deleteSessionById, findSessionOwner, insertSession,
  listSessions,
} from '../db/sessions.ts'
import { deleteUser, findUserByEmail, findUserById, insertUser, updatePassword } from '../db/users.ts'
import { ApiError } from '../lib/errors.ts'
import { hashPassword, verifyPassword } from '../lib/password.ts'
import { createToken, digestToken } from '../lib/tokens.ts'

export type SessionResponse = { token: string; expiresAt: string }
export type SessionInfo = { id: string; createdAt: string; expiresAt: string; current: boolean }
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

    async sessions(session: CurrentSession): Promise<SessionInfo[]> {
      const rows = await listSessions(pool, session.ownerId, session.digest)
      return rows.map(row => ({ ...row, createdAt: row.createdAt.toISOString(), expiresAt: row.expiresAt.toISOString() }))
    },

    async endSession(session: CurrentSession, id: string): Promise<void> {
      if (!await deleteSessionById(pool, session.ownerId, id)) throw new ApiError('NOT_FOUND', 'Session not found')
    },

    async endOtherSessions(session: CurrentSession): Promise<void> {
      await deleteOtherSessions(pool, session.ownerId, session.digest)
    },

    /** Signs out every other device, in case someone else knew the old password. */
    async changePassword(session: CurrentSession, currentPassword: string, newPassword: string): Promise<void> {
      const user = await findUserById(pool, session.ownerId)
      if (!user || !await verifyPassword(user.passwordHash, currentPassword))
        throw new ApiError('WRONG_PASSWORD', 'Password is incorrect')
      const newHash = await hashPassword(newPassword)
      await transaction(pool, async client => {
        if (!await updatePassword(client, user.id, user.passwordHash, newHash))
          throw new ApiError('WRONG_PASSWORD', 'Password is incorrect')
        await deleteOtherSessions(client, user.id, session.digest)
      })
    },

    async deleteAccount(session: CurrentSession, password: string): Promise<void> {
      const user = await findUserById(pool, session.ownerId)
      if (!await verifyPassword(user?.passwordHash, password))
        throw new ApiError('WRONG_PASSWORD', 'Password is incorrect')
      await deleteUser(pool, session.ownerId)
    },
  }
}
