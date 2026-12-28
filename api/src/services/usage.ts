/**
 * Counts provider calls per user per UTC day, in memory: it resets on restart and is not shared
 * between processes. The daily number is a placeholder until the client answers question 9.
 */
export class DailyLimit {
  readonly #limit: number
  readonly #now: () => number
  #day = ''
  readonly #counts = new Map<string, number>()

  constructor(limit: number, now: () => number = Date.now) {
    this.#limit = limit
    this.#now = now
  }

  /** Counts the call up front, so parallel requests cannot slip past the limit. */
  take(ownerId: string): boolean {
    const day = new Date(this.#now()).toISOString().slice(0, 10)
    if (day !== this.#day) {
      this.#day = day
      this.#counts.clear()
    }
    const count = this.#counts.get(ownerId) ?? 0
    if (count >= this.#limit) return false
    this.#counts.set(ownerId, count + 1)
    return true
  }

  /** Gives back a call that the provider did not answer. */
  refund(ownerId: string): void {
    const count = this.#counts.get(ownerId)
    if (count) this.#counts.set(ownerId, count - 1)
  }
}
