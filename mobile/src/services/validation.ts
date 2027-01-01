export function emailError(email: string) {
  const normalized = email.trim()
  const [name, domain, ...extra] = normalized.split('@')
  const validName = /^[^\s@.]+(?:\.[^\s@.]+)*$/u.test(name)
  const validDomain = domain?.includes('.') && domain.split('.').every(label =>
    /^[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?$/u.test(label))
  return !extra.length && validName && validDomain
    ? '' : 'Enter an email like name@example.com.'
}

export function passwordError(password: string) {
  const length = Array.from(password).length
  if (length < 12 || length > 128) return 'Use 12–128 characters.'
  return password.trim() === password ? '' : 'Remove spaces at the beginning or end.'
}

export function confirmError(password: string, confirm: string) {
  return password === confirm ? '' : 'Passwords don’t match.'
}

export function passwordHint(password: string) {
  const count = Array.from(password).length
  if (!count) return 'Use 12–128 characters.'
  if (count < 12) return count + ' / 12 minimum · ' + (12 - count) + ' more needed'
  return passwordError(password) || count + ' / 128 characters'
}
