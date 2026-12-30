import type { Mood } from '../types/contract'

export const faces = [
  { mood: 1, icon: '😞', label: 'Very low' },
  { mood: 2, icon: '🙁', label: 'Low' },
  { mood: 3, icon: '😐', label: 'Okay' },
  { mood: 4, icon: '🙂', label: 'Good' },
  { mood: 5, icon: '😄', label: 'Great' },
] as const

const two = (value: number) => String(value).padStart(2, '0')
/** The phone's own calendar date, not the UTC one. */
export function localDay(date = new Date()) {
  return date.getFullYear() + '-' + two(date.getMonth() + 1) + '-' + two(date.getDate())
}

/** Noon keeps the date right when clocks change. */
export function dayDate(day: string) {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date, 12)
}

export function shiftDay(day: string, offset: number) {
  const date = dayDate(day)
  date.setDate(date.getDate() + offset)
  return localDay(date)
}

/** One entry for each of the last days, oldest first; empty days have no mood. */
export function recentDays(moods: Mood[], today: string, length: number) {
  const found = new Map(moods.map(item => [item.day, item]))
  return Array.from({ length }, (_, i) => {
    const day = shiftDay(today, i - length + 1)
    return { day, entry: found.get(day) }
  })
}

export function dayName(day: string, today: string) {
  if (day === today) return 'Today'
  if (day === shiftDay(today, -1)) return 'Yesterday'
  return dayDate(day).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
}
