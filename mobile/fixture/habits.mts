import { randomUUID } from 'node:crypto'
import { habitIcons } from '../src/types/contract.ts'
import type { FocusSession, Goal, HabitInfo, Message, Mood, Note } from '../src/types/contract.ts'

type Kept = HabitInfo & { days: string[] }
type Space = { habits: Kept[]; focus: FocusSession[]; moods: Mood[]; goals: Goal[]; notes: Note[]; companion: Message[]; coach: Message[] }
const dayMs = 86400000
const date = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v)
  && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().startsWith(v)
const ago = (day: string, n: number) => new Date(Date.parse(day) - n * dayMs).toISOString().slice(0, 10)
const recent = (day: string) => {
  const age = (Date.parse(new Date().toISOString().slice(0, 10)) - Date.parse(day)) / dayMs
  return age >= -1 && age <= 30
}
const lastWeek = (day: string) => [6, 5, 4, 3, 2, 1, 0].map(n => ago(day, n))
function run(days: Set<string>, from: string) {
  let length = 0
  while (days.has(ago(from, length))) length++
  return length
}
const streak = (days: Set<string>, day: string) => run(days, days.has(day) ? day : ago(day, 1))

/** Habits, focus sessions and the weekly review for the local demo. */
export function habits(space: Space, method: string, url: URL, data: Record<string, unknown>,
  send: (status: number, body?: object) => void, fail: (status: number, code: string) => void) {
  const invalid = () => fail(400, 'INVALID_INPUT')
  const missing = () => fail(404, 'NOT_FOUND')
  const keys = (...allowed: string[]) => Object.keys(data).length && Object.keys(data).every(k => allowed.includes(k))
  const [, , kind, id, part, on] = url.pathname.split('/')
  const day = url.searchParams.get('day')
  const createdAt = new Date().toISOString()
  if (kind === 'review') {
    const offset = Number(url.searchParams.get('offset') ?? 0)
    if (method !== 'GET' || !date(day) || !Number.isInteger(offset)) return invalid()
    const period = (to: string) => {
      const from = ago(to, 6)
      const inside = (value: string) => value >= from && value <= to
      const at = (time: string | null) => !!time && inside(new Date(Date.parse(time) + offset * 60000).toISOString().slice(0, 10))
      const moods = space.moods.filter(m => inside(m.day))
      return {
        moodAverage: moods.length ? Math.round(moods.reduce((sum, m) => sum + m.mood, 0) * 10 / moods.length) / 10 : null,
        checkIns: moods.length, habitsDone: space.habits.flatMap(h => h.days).filter(inside).length,
        focusMinutes: space.focus.filter(f => inside(f.day)).reduce((sum, f) => sum + f.minutes, 0),
        goalsDone: space.goals.filter(g => at(g.completedAt)).length, notesSaved: space.notes.filter(n => at(n.createdAt)).length,
        messagesSent: [...space.companion, ...space.coach].filter(m => m.role === 'user' && at(m.createdAt)).length,
      }
    }
    return send(200, { from: ago(day, 6), to: day, current: period(day), previous: period(ago(day, 7)) })
  }
  if (kind === 'focus') {
    if (method === 'GET' && id === 'summary') {
      if (!date(day)) return invalid()
      const list = space.focus.filter(f => f.day <= day)
      const minutes = (value: string) => list.filter(f => f.day === value).reduce((sum, f) => sum + f.minutes, 0)
      return send(200, { day, streak: streak(new Set(list.map(f => f.day)), day), week: lastWeek(day).map(minutes),
        totalMinutes: list.reduce((sum, f) => sum + f.minutes, 0), totalSessions: list.length })
    }
    if (method !== 'POST' || id) return missing()
    const minutes = data.minutes as number
    if (!keys('day', 'minutes') || !date(data.day) || !recent(data.day) || !Number.isInteger(minutes) || minutes < 1 || minutes > 180) return invalid()
    const session = { id: randomUUID(), day: data.day, minutes, createdAt }
    space.focus.push(session)
    return send(201, session)
  }
  const info = ({ days: _, ...habit }: Kept) => habit
  if (!id && method === 'GET') {
    if (!date(day)) return invalid()
    return send(200, { items: space.habits.map(habit => {
      const days = new Set(habit.days.filter(value => value <= day))
      return { ...info(habit), streak: streak(days, day), total: days.size,
        best: Math.max(0, ...[...days].map(value => run(days, value))), week: lastWeek(day).map(value => days.has(value)) }
    }) })
  }
  const title = typeof data.title === 'string' ? data.title.trim() : ''
  const valid = keys('title', 'icon') && (!('title' in data) || (!!title && [...title].length <= 60))
    && (!('icon' in data) || habitIcons.some(icon => icon === data.icon))
  if (!id && method === 'POST') {
    if (!valid || !title) return invalid()
    if (space.habits.length >= 30) return fail(429, 'LIMIT')
    const habit: Kept = { id: randomUUID(), title, icon: (data.icon ?? 'star') as Kept['icon'], createdAt, days: [] }
    space.habits.push(habit)
    return send(201, info(habit))
  }
  const habit = space.habits.find(h => h.id === id)
  if (!habit) return missing()
  if (part === 'days') {
    if (!date(on) || (method === 'PUT' && !recent(on))) return invalid()
    habit.days = habit.days.filter(value => value !== on)
    if (method === 'PUT') habit.days.push(on)
    return send(204)
  }
  if (method === 'DELETE') {
    space.habits.splice(space.habits.indexOf(habit), 1)
    return send(204)
  }
  if (method !== 'PATCH' || !valid) return invalid()
  Object.assign(habit, data, title ? { title } : {})
  return send(200, info(habit))
}
