import type { RequestHandler } from 'express'
import { z } from 'zod'
import { dateOnly } from '../lib/fields.ts'
import { currentSession } from '../middleware/auth.ts'
import { validatedQuery } from '../middleware/validate.ts'
import type { ReviewService } from '../services/review.ts'

/** offset is minutes ahead of UTC: 330 in India. */
export const reviewSchema = z.object({
  day: dateOnly,
  offset: z.string().regex(/^-?\d{1,3}$/).transform(Number).refine(value => Math.abs(value) <= 840).default(0),
}).strict()

type ReviewQuery = z.output<typeof reviewSchema>

export function createReviewController(review: ReviewService) {
  const week: RequestHandler = async (_req, res) => {
    const { day, offset } = validatedQuery<ReviewQuery>(res)
    res.json(await review.week(currentSession(res).ownerId, day, offset))
  }

  return { week }
}
