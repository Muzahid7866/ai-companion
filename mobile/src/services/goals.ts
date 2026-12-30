import type { Goal } from '../types/contract'
import { dayDate, localDay } from './moods.ts'

export function progress({ steps, status }: Pick<Goal, 'steps' | 'status'>) {
  if (!steps.length) return status === 'done' ? 100 : 0
  return Math.round(steps.filter(step => step.done).length / steps.length * 100)
}

export function dueLabel(goal: Pick<Goal, 'targetDate' | 'status'>, today: string) {
  if (!goal.targetDate || goal.status !== 'active') return ''
  const days = Math.round((dayDate(goal.targetDate).getTime() - dayDate(today).getTime()) / 86400000)
  if (days < 0) return days === -1 ? '1 day late' : -days + ' days late'
  if (days === 0) return 'Due today'
  return days === 1 ? 'Due tomorrow' : days + ' days left'
}

export const stepLines = (text: string) => text.split('\n').map(line => line.trim()).filter(Boolean)

const long = (text: string, max: number) => [...text.trim()].length > max
export function goalError(title: string, details: string, date: string, steps: string) {
  if (!title.trim()) return 'Give your goal a name.'
  if (long(title, 120)) return 'Use a name of up to 120 characters.'
  if (long(details, 500)) return 'Use details of up to 500 characters.'
  const day = date.trim()
  if (day && (!/^\d{4}-\d{2}-\d{2}$/.test(day) || localDay(dayDate(day)) !== day || day < '2000' || day > '2100-12-31')) {
    return 'Enter a real date like 2027-03-31 or leave it blank.'
  }
  const lines = stepLines(steps)
  if (lines.length > 20) return 'Use up to 20 steps.'
  return lines.some(line => long(line, 200)) ? 'Use up to 200 characters for each step.' : ''
}
