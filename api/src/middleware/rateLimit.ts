import type { RequestHandler } from 'express'
import { ApiError } from '../lib/errors.ts'

type Options = { maxAttempts: number; windowMs: number; maxKeys?: number; now?: () => number }

/** In-memory counter: it resets on restart and is not shared between processes. */
export class AttemptLimiter {
  readonly #entries = new Map<string, { count: number; resetAt: number }>()
  readonly #options: Required<Options>

  constructor(options: Options) {
    this.#options = { maxKeys: 10_000, now: Date.now, ...options }
  }

  /** Counts the attempt up front, so parallel guesses cannot slip past the limit. */
  take(key: string): boolean {
    const { maxAttempts, windowMs, now } = this.#options
    const entry = this.#entries.get(key)
    if (entry && entry.resetAt > now()) {
      if (entry.count >= maxAttempts) return false
      entry.count++
      return true
    }
    this.#entries.delete(key)
    this.#makeRoom()
    this.#entries.set(key, { count: 1, resetAt: now() + windowMs })
    return true
  }

  /** Gives back one attempt that failed for reasons unrelated to the password. */
  refund(key: string): void {
    const entry = this.#entries.get(key)
    if (entry && entry.count > 0) entry.count--
  }

  reset(key: string): void {
    this.#entries.delete(key)
  }

  /** Entries are in insertion order with one fixed window, so the oldest expires first. */
  #makeRoom(): void {
    for (const [key, entry] of this.#entries) {
      if (entry.resetAt > this.#options.now() && this.#entries.size < this.#options.maxKeys) return
      this.#entries.delete(key)
    }
  }
}

/** Runs after validateBody, which supplies the normalized email. */
export function limitLogin(limiter: AttemptLimiter): RequestHandler {
  return (req, res, next) => {
    const key = `${req.ip} ${req.body.email}`
    if (!limiter.take(key)) throw new ApiError('LIMIT', 'Too many attempts. Try again later')
    res.on('finish', () => {
      if (res.statusCode === 200) limiter.reset(key)
      else if (res.statusCode >= 500) limiter.refund(key)
    })
    next()
  }
}
