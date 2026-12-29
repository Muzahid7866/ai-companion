import type { Message, Note } from '../types/contract'

export function matches<T extends Pick<Note, 'text'>>(items: T[], query: string) {
  const key = query.trim().normalize('NFC').toLowerCase()
  return key ? items.filter(item => item.text.normalize('NFC').toLowerCase().includes(key)) : items
}

export const noteOrders = ['Newest first', 'Oldest first', 'A–Z'] as const
export type NoteOrder = typeof noteOrders[number]

export function findNotes(notes: Note[], query: string, order: NoteOrder) {
  const result = matches(notes, query)
  // The API already returns newest first. Preserve its order for equal timestamps.
  if (order === 'Oldest first') return [...result].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
  if (order === 'A–Z') return [...result].sort((a, b) => a.text.localeCompare(b.text, undefined, { sensitivity: 'base' }))
  return result
}

export function dayLabel(item: Message, previous?: Message, now = new Date()) {
  const date = new Date(item.createdAt)
  const day = date.toDateString()
  if (previous && day === new Date(previous.createdAt).toDateString()) return ''
  if (day === now.toDateString()) return 'Today'
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (day === yesterday.toDateString()) return 'Yesterday'
  return date.toLocaleDateString(undefined, {
    day: 'numeric', month: 'short', year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  })
}

export function preview(visible: boolean, draft: string, saved: string | undefined, fallback: string) {
  if (!visible) return 'Preview hidden'
  return draft ? 'Draft · ' + draft : saved || fallback
}
