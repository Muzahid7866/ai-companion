import { ApiError } from './errors.ts'

const DAY_MS = 86_400_000
/** A missed day can be filled in for this long. */
const BACKFILL_DAYS = 30

export const dayNumber = (day: string) => Date.parse(day) / DAY_MS
export const addDays = (day: string, days: number) => new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10)

/** The app sends its local date, which can be one day ahead of UTC. */
export function checkRecentDay(day: string, now: number): void {
  const today = Math.floor(now / DAY_MS)
  if (dayNumber(day) > today + 1 || dayNumber(day) < today - BACKFILL_DAYS)
    throw new ApiError('INVALID_INPUT', 'Choose a day in the last 30 days')
}

/** Days in a row up to `day`, or up to the day before when `day` is still open. Takes days up to `day`, newest first. */
export function currentStreak(days: string[], day: string): number {
  const ages = days.map(value => dayNumber(day) - dayNumber(value))
  const first = ages[0]
  if (first === undefined || first > 1) return 0
  let streak = 0
  while (ages[streak] === first + streak) streak++
  return streak
}

/** The longest run of days in a row. Takes days newest first. */
export function bestStreak(days: string[]): number {
  let [best, run] = [0, 0]
  days.forEach((day, index) => {
    const newer = days[index - 1]
    run = newer !== undefined && dayNumber(newer) - dayNumber(day) === 1 ? run + 1 : 1
    best = Math.max(best, run)
  })
  return best
}
