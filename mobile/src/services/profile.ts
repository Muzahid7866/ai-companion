export const languages = ['English', 'Hindi', 'Hinglish'] as const
export type Details = { name: string; phone: string; city: string; language: typeof languages[number] }
export type Customer = Details & { id: string; email: string; createdAt: string }
export type ProfileData = Customer & { role: 'customer' | 'admin' }
export type Entry = Customer & { source: 'manual' | 'registered' }
export type Directory = { items: Entry[]; total: number; matching: number; offset: number }

export function blankDetails(): Details {
  return { name: '', phone: '', city: '', language: 'English' }
}

export function cleanDetails(input: Details): Details {
  return { name: input.name.trim(), phone: input.phone.trim(), city: input.city.trim(), language: input.language }
}

export function detailsError(input: Details) {
  const { name, phone, city, language } = cleanDetails(input)
  if ([...name].length > 80 || /[\u0000-\u001f\u007f]/.test(name)) return 'Use a name of up to 80 characters.'
  if ([...city].length > 80 || /[\u0000-\u001f\u007f]/.test(city)) return 'Use a city of up to 80 characters.'
  if (phone && (!/^\+?[0-9 ()-]{7,24}$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, '')))) {
    return 'Enter a phone number with 7 to 15 digits or leave it blank.'
  }
  if (!languages.includes(language)) return 'Choose a language.'
  return ''
}

export function validDetails(value: unknown): value is Details {
  if (!value || typeof value !== 'object') return false
  const d = value as Details
  return typeof d.name === 'string' && typeof d.city === 'string' && typeof d.phone === 'string'
    && !detailsError(d) && d.name === d.name.trim() && d.city === d.city.trim() && d.phone === d.phone.trim()
}

function customer(value: unknown): value is Customer {
  const row = value as Customer
  return validDetails(value) && typeof row.id === 'string' && !!row.id &&
    typeof row.email === 'string' && row.email.includes('@') &&
    typeof row.createdAt === 'string' && Number.isFinite(Date.parse(row.createdAt))
}

export function isProfile(value: unknown): value is ProfileData {
  return customer(value) && 'role' in value && (value.role === 'customer' || value.role === 'admin')
}

export function isEntry(value: unknown): value is Entry {
  return customer(value) && 'source' in value && (value.source === 'registered' || value.source === 'manual')
}

export function isDirectory(value: unknown): value is Directory {
  if (!value || typeof value !== 'object') return false
  const page = value as Directory
  return [page.total, page.matching, page.offset].every(n => Number.isSafeInteger(n) && n >= 0)
    && page.matching <= page.total && Array.isArray(page.items) && page.items.length <= 20
    && page.items.every(isEntry) && page.items.length <= page.matching
}

export function initials(name: string, email: string) {
  const parts = name.trim().split(/\s+/)
  return (name.trim() ? parts.slice(0, 2).map(part => [...part][0]).join('') : [...email][0] || '?').toUpperCase()
}
