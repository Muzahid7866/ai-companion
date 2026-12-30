import type { Pool } from 'pg'
import { findPeriod, type Period } from '../db/review.ts'
import { addDays } from '../lib/days.ts'

/** The seven days up to `to`, and the seven before them. */
export type Review = { from: string; to: string; current: Period; previous: Period }
export type ReviewService = ReturnType<typeof createReviewService>

export function createReviewService(pool: Pool) {
  return {
    /** Counted from the user's own records. Nothing goes to the AI provider. */
    async week(ownerId: string, day: string, offset: number): Promise<Review> {
      const from = addDays(day, -6)
      const [current, previous] = await Promise.all([
        findPeriod(pool, ownerId, from, day, offset),
        findPeriod(pool, ownerId, addDays(day, -13), addDays(day, -7), offset),
      ])
      return { from, to: day, current, previous }
    },
  }
}
