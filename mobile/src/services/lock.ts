/** How long the app may stay in the background before it asks again. */
export const grace = 30_000

/** Locks when the time away is over the limit, or when the clock was moved back. */
export function shouldLock(enabled: boolean, leftAt: number | null, now: number) {
  if (!enabled || leftAt === null) return false
  const away = now - leftAt
  return away < 0 || away >= grace
}
