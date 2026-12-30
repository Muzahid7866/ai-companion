import type { Pool } from 'pg'
import { deleteFocus, focusMinutesOn, insertFocus, listFocus, listFocusDays, type FocusSession } from '../db/focus.ts'
import { transaction } from '../db/pool.ts'
import { lockOwner } from '../db/users.ts'
import { addDays, checkRecentDay, currentStreak } from '../lib/days.ts'
import { ApiError } from '../lib/errors.ts'

const MINUTES_IN_A_DAY = 1440

/** week has the minutes of seven days, oldest first; the last one is the asked day. */
export type FocusSummary = { day: string; streak: number; totalMinutes: number; totalSessions: number; week: number[] }
export type FocusService = ReturnType<typeof createFocusService>

export function createFocusService(pool: Pool, now: () => number = Date.now) {
  return {
    /** The app sends a session once it is finished. */
    async save(ownerId: string, day: string, minutes: number): Promise<FocusSession> {
      checkRecentDay(day, now())
      return transaction(pool, async client => {
        await lockOwner(client, ownerId)
        if (await focusMinutesOn(client, ownerId, day) + minutes > MINUTES_IN_A_DAY)
          throw new ApiError('LIMIT', 'A day has only 24 hours of focus time')
        return insertFocus(client, ownerId, day, minutes)
      })
    },

    list(ownerId: string, from: string, to: string): Promise<FocusSession[]> {
      return listFocus(pool, ownerId, from, to)
    },

    async summary(ownerId: string, day: string): Promise<FocusSummary> {
      const days = await listFocusDays(pool, ownerId, day)
      const minutes = new Map(days.map(row => [row.day, row.minutes]))
      return {
        day,
        streak: currentStreak(days.map(row => row.day), day),
        totalMinutes: days.reduce((sum, row) => sum + row.minutes, 0),
        totalSessions: days.reduce((sum, row) => sum + row.sessions, 0),
        week: [6, 5, 4, 3, 2, 1, 0].map(age => minutes.get(addDays(day, -age)) ?? 0),
      }
    },

    async remove(ownerId: string, id: string): Promise<void> {
      if (!await deleteFocus(pool, ownerId, id)) throw new ApiError('NOT_FOUND', 'Focus session not found')
    },
  }
}
