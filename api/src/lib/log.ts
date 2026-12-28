/**
 * Logs where an error happened but not its message: PostgreSQL and parser
 * messages can contain request values such as an email address.
 */
export function logError(context: string, error: unknown): void {
  if (!(error instanceof Error)) return console.error(context)
  const code = 'code' in error ? String(error.code) : 'none'
  const frames = (error.stack ?? '').split('\n').filter(line => /^\s+at /.test(line)).slice(0, 6)
  console.error([`${context}: ${error.name} (code ${code})`, ...frames].join('\n'))
}
