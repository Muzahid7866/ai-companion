/** In memory for this signed-in session only. The clock keeps running across tabs. */
export type Focus = { duration: number; remaining: number; deadline: number | null }

export function freshFocus(minutes: number): Focus {
  const duration = minutes * 60000
  return { duration, remaining: duration, deadline: null }
}

export function timeLeft(timer: Focus, now: number) {
  return timer.deadline === null ? timer.remaining : Math.max(0, Math.min(timer.remaining, timer.deadline - now))
}

export function toggleFocus(timer: Focus, now: number): Focus {
  const left = timeLeft(timer, now)
  if (timer.deadline !== null && left > 0) return { ...timer, remaining: left, deadline: null }
  const remaining = left || timer.duration
  return { ...timer, remaining, deadline: now + remaining }
}

export function clockText(ms: number) {
  const total = Math.ceil(ms / 1000)
  return [Math.floor(total / 60), total % 60].map(v => String(v).padStart(2, '0')).join(':')
}
