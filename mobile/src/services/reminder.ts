export const reminderTimes = [
  { value: '8', label: '8 AM' }, { value: '13', label: '1 PM' },
  { value: '18', label: '6 PM' }, { value: '21', label: '9 PM' },
] as const
export type ReminderTime = typeof reminderTimes[number]['value']
export const defaultTime: ReminderTime = '21'

/** Reads the time back from what the phone has scheduled. null means there is no usable reminder. */
export function scheduledTime(trigger: unknown): ReminderTime | null {
  if (!trigger || typeof trigger !== 'object') return null
  const { type, hour } = trigger as { type?: unknown; hour?: unknown }
  if (type !== 'daily') return null
  return reminderTimes.find(time => time.value === String(hour))?.value ?? null
}
