import type { Pool } from 'pg'
import {
  clearHabitDay, countHabits, deleteHabit, insertHabit, listHabits, markHabitDay, updateHabit,
  type Habit, type HabitChange, type NewHabit,
} from '../db/habits.ts'
import { transaction } from '../db/pool.ts'
import { lockOwner } from '../db/users.ts'
import { addDays, bestStreak, checkRecentDay, currentStreak } from '../lib/days.ts'
import { ApiError } from '../lib/errors.ts'

/** Contract 0.6 limit. */
export const MAX_HABITS = 30

/** week has seven entries, oldest first; the last one is the asked day. */
export type HabitProgress = Habit & { streak: number; best: number; total: number; week: boolean[] }
export type HabitService = ReturnType<typeof createHabitService>

export function createHabitService(pool: Pool, now: () => number = Date.now) {
  const missing = () => new ApiError('NOT_FOUND', 'Habit not found')

  return {
    async list(ownerId: string, day: string): Promise<HabitProgress[]> {
      const week = [6, 5, 4, 3, 2, 1, 0].map(age => addDays(day, -age))
      return (await listHabits(pool, ownerId, day)).map(({ days, ...habit }) => ({
        ...habit,
        streak: currentStreak(days, day),
        best: bestStreak(days),
        total: days.length,
        week: week.map(value => days.includes(value)),
      }))
    },

    create(ownerId: string, habit: NewHabit): Promise<Habit> {
      return transaction(pool, async client => {
        await lockOwner(client, ownerId)
        if (await countHabits(client, ownerId) >= MAX_HABITS)
          throw new ApiError('LIMIT', `You can keep up to ${MAX_HABITS} habits`)
        return insertHabit(client, ownerId, habit)
      })
    },

    async change(ownerId: string, id: string, change: HabitChange): Promise<Habit> {
      const habit = await updateHabit(pool, ownerId, id, change)
      if (!habit) throw missing()
      return habit
    },

    async remove(ownerId: string, id: string): Promise<void> {
      if (!await deleteHabit(pool, ownerId, id)) throw missing()
    },

    async mark(ownerId: string, id: string, day: string): Promise<void> {
      checkRecentDay(day, now())
      if (!await markHabitDay(pool, ownerId, id, day)) throw missing()
    },

    async clear(ownerId: string, id: string, day: string): Promise<void> {
      if (!await clearHabitDay(pool, ownerId, id, day)) throw missing()
    },
  }
}
