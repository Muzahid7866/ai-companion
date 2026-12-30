import type { Pool } from 'pg'
import { deleteMood, listMoodDays, listMoods, saveMood, type Mood } from '../db/moods.ts'
import { CRISIS_REPLY, isCrisis } from '../lib/crisis.ts'
import { checkRecentDay, currentStreak, dayNumber } from '../lib/days.ts'
import { ApiError, ownerRequired } from '../lib/errors.ts'

export type SavedMood = { entry: Mood; support: string | null }
export type MoodSummary = {
  day: string
  /** Days in a row up to today, or up to yesterday when today has no check-in yet. */
  streak: number
  total: number
  average7: number | null
  average30: number | null
  /** How often each mood was chosen in the last 30 days, from mood 1 to mood 5. */
  counts30: number[]
}
export type MoodService = ReturnType<typeof createMoodService>

export function createMoodService(pool: Pool, now: () => number = Date.now) {
  return {
    /** One check-in per day; saving again replaces it. Never sent to the AI provider. */
    async save(ownerId: string, day: string, mood: number, note: string): Promise<SavedMood> {
      checkRecentDay(day, now())
      const entry = await ownerRequired(saveMood(pool, ownerId, day, mood, note))
      return { entry, support: isCrisis(note) ? CRISIS_REPLY : null }
    },

    list(ownerId: string, from: string, to: string): Promise<Mood[]> {
      return listMoods(pool, ownerId, from, to)
    },

    async summary(ownerId: string, day: string): Promise<MoodSummary> {
      const today = dayNumber(day)
      const rows = await listMoodDays(pool, ownerId, day)
      const days = rows.map(row => ({ age: today - dayNumber(row.day), mood: row.mood }))
      const average = (length: number) => {
        const moods = days.filter(row => row.age < length).map(row => row.mood)
        return moods.length ? Math.round(moods.reduce((sum, mood) => sum + mood, 0) / moods.length * 10) / 10 : null
      }
      return {
        day, streak: currentStreak(rows.map(row => row.day), day), total: days.length, average7: average(7), average30: average(30),
        counts30: [1, 2, 3, 4, 5].map(mood => days.filter(row => row.age < 30 && row.mood === mood).length),
      }
    },

    async remove(ownerId: string, day: string): Promise<void> {
      if (!await deleteMood(pool, ownerId, day)) throw new ApiError('NOT_FOUND', 'Check-in not found')
    },
  }
}
