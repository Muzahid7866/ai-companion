import type { Pool } from 'pg'
import { deleteMood, listMoodDays, listMoods, saveMood, type Mood } from '../db/moods.ts'
import { CRISIS_REPLY, isCrisis } from '../lib/crisis.ts'
import { ApiError, ownerRequired } from '../lib/errors.ts'

const DAY_MS = 86_400_000
/** A missed day can be filled in for this long. */
const BACKFILL_DAYS = 30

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

const dayNumber = (day: string) => Date.parse(day) / DAY_MS

export function createMoodService(pool: Pool, now: () => number = Date.now) {
  return {
    /** One check-in per day; saving again replaces it. Never sent to the AI provider. */
    async save(ownerId: string, day: string, mood: number, note: string): Promise<SavedMood> {
      // The app sends its local date, which can be one day ahead of UTC.
      const today = Math.floor(now() / DAY_MS)
      if (dayNumber(day) > today + 1 || dayNumber(day) < today - BACKFILL_DAYS)
        throw new ApiError('INVALID_INPUT', 'Choose a day in the last 30 days')
      const entry = await ownerRequired(saveMood(pool, ownerId, day, mood, note))
      return { entry, support: isCrisis(note) ? CRISIS_REPLY : null }
    },

    list(ownerId: string, from: string, to: string): Promise<Mood[]> {
      return listMoods(pool, ownerId, from, to)
    },

    async summary(ownerId: string, day: string): Promise<MoodSummary> {
      const today = dayNumber(day)
      const days = (await listMoodDays(pool, ownerId, day)).map(row => ({ age: today - dayNumber(row.day), mood: row.mood }))
      const average = (length: number) => {
        const moods = days.filter(row => row.age < length).map(row => row.mood)
        return moods.length ? Math.round(moods.reduce((sum, mood) => sum + mood, 0) / moods.length * 10) / 10 : null
      }
      const first = days[0]?.age ?? 0
      let streak = 0
      if (first <= 1) while (days[streak]?.age === first + streak) streak++
      return {
        day, streak, total: days.length, average7: average(7), average30: average(30),
        counts30: [1, 2, 3, 4, 5].map(mood => days.filter(row => row.age < 30 && row.mood === mood).length),
      }
    },

    async remove(ownerId: string, day: string): Promise<void> {
      if (!await deleteMood(pool, ownerId, day)) throw new ApiError('NOT_FOUND', 'Check-in not found')
    },
  }
}
