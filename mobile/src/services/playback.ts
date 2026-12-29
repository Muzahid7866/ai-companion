export function clockText(value: number) {
  const seconds = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

export function playbackPosition(current: number, duration: number) {
  const total = Number.isFinite(duration) && duration > 0 ? duration : 0
  const elapsed = Number.isFinite(current) ? Math.max(0, Math.min(current, total)) : 0
  return {
    elapsed, total, percent: total ? Math.round(100 * elapsed / total) : 0,
    back: Math.max(0, elapsed - 5), forward: Math.min(total, elapsed + 5),
  }
}
