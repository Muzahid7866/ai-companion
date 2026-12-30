import { Router } from 'express'
import { createReviewController, reviewSchema } from '../controllers/review.ts'
import { requireSession } from '../middleware/auth.ts'
import { validateQuery } from '../middleware/validate.ts'
import type { AuthService } from '../services/auth.ts'
import type { ReviewService } from '../services/review.ts'

export function reviewRoutes(auth: AuthService, review: ReviewService): Router {
  return Router().get('/review', requireSession(auth), validateQuery(reviewSchema), createReviewController(review).week)
}
