import { randomUUID } from 'node:crypto'
import type { Mood, Goal, Step } from '../src/types/contract.ts'

const dayMs = 86400000
function date(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString().startsWith(value)
}
function words(v: unknown, max: number, optional = false): v is string {
  return typeof v === 'string' && (optional || !!v.trim()) && [...v].length <= max
}
const step = (text: string): Step => ({ id: randomUUID(), text, done: false })

function summary(moods: Mood[], day: string) {
  const values = new Map(moods.map(m => [m.day, m.mood]))
  const ago = (n: number) => new Date(Date.parse(day) - n * dayMs).toISOString().slice(0, 10)
  const start = values.has(day) ? 0 : 1
  let streak = 0
  while (values.has(ago(start + streak))) streak++
  const recent = Array.from({ length: 30 }, (_, i) => values.get(ago(i)))
  function average(days: number) {
    const list = recent.slice(0, days).filter((v): v is number => v !== undefined)
    return list.length ? Math.round(list.reduce((a,b) => a+b, 0) * 10 / list.length) / 10 : null
  }
  return { day, streak, total: moods.length, average7: average(7), average30: average(30),
    counts30: [1,2,3,4,5].map(v => recent.filter(m => m === v).length) }
}

export function tracker(space: { moods: Mood[], goals: Goal[] }, method: string, url: URL,
  data: Record<string, unknown>, send: (status: number, body?: object) => void,
  fail: (status: number, code: string) => void) {
  const invalid = () => fail(400, 'INVALID_INPUT')
  const missing = () => fail(404, 'NOT_FOUND')
  const limit = () => fail(429, 'LIMIT')
  const keys = (...allowed: string[]) => Object.keys(data).length && Object.keys(data).every(k => allowed.includes(k))
  const now = new Date().toISOString()
  const [, , kind, id, part, stepId] = url.pathname.split('/')
  const query = url.searchParams
  if (kind === 'moods') {
    if (method === 'GET' && id === 'summary') {
      const day = query.get('day')
      return date(day) ? send(200, summary(space.moods, day)) : invalid()
    }
    if (method === 'GET' && !id) {
      const from = query.get('from'), to = query.get('to')
      if (!date(from) || !date(to) || from > to || Date.parse(to)-Date.parse(from) >= 366*dayMs) return invalid()
      return send(200, { items: space.moods.filter(m => m.day >= from && m.day <= to)
        .sort((a,b) => b.day.localeCompare(a.day)) })
    }
    if (!date(id) || part) return invalid()
    const index = space.moods.findIndex(m => m.day === id)
    if (method === 'DELETE') {
      if (index < 0) return missing()
      space.moods.splice(index, 1)
      return send(204)
    }
    const age = (Date.parse(now.slice(0,10)) - Date.parse(id)) / dayMs
    const { mood, note = '' } = data
    if (method !== 'PUT' || age < -1 || age > 30 || !keys('mood','note') || typeof mood !== 'number'
      || !Number.isInteger(mood) || mood < 1 || mood > 5 || !words(note,1000,true)) return invalid()
    const entry = { day: id, mood, note, updatedAt: now }
    if (index < 0) space.moods.push(entry)
    else space.moods[index] = entry
    // Synthetic demo only. No clinical assessment or provider calls.
    return send(200, { entry, support: note === '/support' ? 'Sample support notice for testing.' : null })
  }
  const goals = space.goals
  if (!id && method === 'GET') {
    const status = query.get('status')
    return send(200, { items: goals.filter(g => !status || g.status === status)
      .sort((a,b) => Number(b.status === 'active') - Number(a.status === 'active')) })
  }
  if (!id && method === 'POST') {
    const { title, details = '', targetDate = null, steps = [] } = data
    if (!keys('title','details','targetDate','steps') || !words(title,120) || !words(details,500,true)
      || (targetDate !== null && !date(targetDate)) || !Array.isArray(steps) || !steps.every(s => words(s,200))) return invalid()
    if (goals.length >= 100 || steps.length > 20) return limit()
    goals.unshift({ id: randomUUID(), title, details, targetDate, steps: steps.map(step),
      status: 'active', createdAt: now, completedAt: null })
    return send(201, goals[0])
  }
  const goal = goals.find(g => g.id === id)
  if (!goal) return missing()
  if (!part && method === 'DELETE') {
    goals.splice(goals.indexOf(goal), 1)
    return send(204)
  }
  if (!part && method === 'PATCH') {
    if (!keys('title','details','targetDate','status') || ('title' in data && !words(data.title,120))
      || ('details' in data && !words(data.details,500,true))
      || ('targetDate' in data && data.targetDate !== null && !date(data.targetDate))
      || ('status' in data && !['active','done','archived'].some(v => v === data.status))) return invalid()
    Object.assign(goal, data)
    goal.completedAt = goal.status === 'done' ? goal.completedAt ?? now : null
    return send(200, goal)
  }
  if (part !== 'steps') return missing()
  if (!stepId && method === 'POST') {
    if (!keys('text') || !words(data.text,200)) return invalid()
    if (goal.steps.length >= 20) return limit()
    goal.steps.push(step(data.text))
    return send(201, goal)
  }
  const item = goal.steps.find(s => s.id === stepId)
  if (!item) return missing()
  if (method === 'DELETE') goal.steps.splice(goal.steps.indexOf(item), 1)
  else if (method === 'PATCH' && keys('text','done') && (!('text' in data) || words(data.text,200))
    && (!('done' in data) || typeof data.done === 'boolean')) Object.assign(item, data)
  else return invalid()
  return send(200, goal)
}
