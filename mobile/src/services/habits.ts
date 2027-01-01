import type { Habit, HabitInput, Review } from '../types/contract'

export const icons: ReadonlyArray<{ value: HabitInput['icon']; icon: string; label: string }> = [
  { value: 'star', icon: '⭐', label: 'Other' },
  { value: 'water', icon: '💧', label: 'Water' },
  { value: 'walk', icon: '🚶', label: 'Walk' },
  { value: 'exercise', icon: '💪', label: 'Exercise' },
  { value: 'read', icon: '📖', label: 'Read' },
  { value: 'study', icon: '✏️', label: 'Study' },
  { value: 'sleep', icon: '😴', label: 'Sleep' },
  { value: 'calm', icon: '🧘', label: 'Calm' },
]
export const picture = (value: HabitInput['icon']) => icons.find(item => item.value === value)!.icon

/** One tap adds one of these when there are no habits yet. */
export const starters: HabitInput[] = [
  { title: 'Drink water', icon: 'water' }, { title: 'Walk 20 minutes', icon: 'walk' }, { title: 'Read 10 pages', icon: 'read' },
]

export const doneToday = (habit: Habit) => habit.week[6]
export const days = (n: number) => n + (n === 1 ? ' day' : ' days')

export function habitError(title: string) {
  const length = [...title.trim()].length
  return !length ? 'Enter a habit.' : length > 60 ? 'Use up to 60 characters.' : ''
}

export function duration(minutes: number) {
  const hours = Math.floor(minutes / 60)
  return !hours ? minutes + ' min' : hours + ' h' + (minutes % 60 ? ' ' + minutes % 60 + ' min' : '')
}

export function reviewRows({ current, previous }: Review) {
  return [
    ['Average mood', current.moodAverage ?? '–', previous.moodAverage ?? '–'],
    ['Mood check-ins', current.checkIns, previous.checkIns],
    ['Habits done', current.habitsDone, previous.habitsDone],
    ['Focus time', duration(current.focusMinutes), duration(previous.focusMinutes)],
    ['Goals finished', current.goalsDone, previous.goalsDone],
    ['Notes saved', current.notesSaved, previous.notesSaved],
    ['Messages sent', current.messagesSent, previous.messagesSent],
  ] as const
}

/** One kind line. It names only what went well and never scolds. */
export function headline({ current, previous }: Review) {
  if (current.goalsDone) return current.goalsDone === 1 ? 'You finished a goal. Well done!' : 'You finished ' + current.goalsDone + ' goals. Well done!'
  if (current.habitsDone > previous.habitsDone) return 'More habits done than the week before. Nice!'
  if (current.focusMinutes > previous.focusMinutes) return 'More focus time than the week before. Nice!'
  if (current.habitsDone || current.focusMinutes || current.checkIns) return 'You kept showing up. That counts.'
  return 'A fresh start. One small step is enough.'
}

// Both API series run from six days ago through the requested local day.
export function weekActivity(habits: Pick<Habit, 'week'>[], focus: number[]) {
  return focus.map((minutes, i) => ({
    minutes, completed: habits.filter(habit => habit.week[i]).length,
  }))
}
