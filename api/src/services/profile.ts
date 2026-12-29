import type { Pool } from 'pg'
import { findProfile, updateProfile, type Details, type ProfileRow } from '../db/profiles.ts'
import { ApiError } from '../lib/errors.ts'

export type Profile = Details & { id: string; email: string; createdAt: string; role: 'customer' }
export type ProfileService = ReturnType<typeof createProfileService>

export function toProfile(row: ProfileRow | undefined): Profile {
  // The account was deleted after the session check.
  if (!row) throw new ApiError('UNAUTHORIZED', 'Sign in again')
  // Contract 0.4 has no other role, so nothing is stored.
  return { ...row, createdAt: row.createdAt.toISOString(), role: 'customer' }
}

export function createProfileService(pool: Pool) {
  return {
    async get(ownerId: string): Promise<Profile> {
      return toProfile(await findProfile(pool, ownerId))
    },

    async save(ownerId: string, details: Details): Promise<Profile> {
      return toProfile(await updateProfile(pool, ownerId, details))
    },
  }
}
