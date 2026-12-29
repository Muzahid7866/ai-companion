import { z } from 'zod'

// Not z.coerce: it would turn an empty value into 0.
const integer = (min: number, max: number) =>
  z.string().regex(/^\d+$/, 'must be a whole number').transform(Number).pipe(z.number().min(min).max(max))

const schema = z.object({
  HOST: z.string().trim().min(1).default('127.0.0.1'),
  PORT: integer(1, 65535).default(3000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  // Contract 0.1 caps a session at 24 hours.
  SESSION_TTL_HOURS: integer(1, 24).default(24),
  LOGIN_MAX_ATTEMPTS: integer(1, 100).default(5),
  LOGIN_WINDOW_MINUTES: integer(1, 1440).default(15),
  // mock-down is the mock with every call failing, to show an outage in a demo.
  AI_PROVIDER: z.enum(['mock', 'mock-down']).default('mock'),
  SPEECH_PROVIDER: z.enum(['mock', 'mock-down']).default('mock'),
  // Placeholder until the client sets a usage cap (Client-Scope question 9).
  PROVIDER_DAILY_LIMIT: integer(1, 100_000).default(200),
})

export type Env = z.output<typeof schema>

/** Throws an error that names the bad variables but never prints their values. */
export function loadEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source)
  if (result.success) return result.data
  const names = [...new Set(result.error.issues.map(issue => issue.path.join('.')))]
  throw new Error(`Invalid or missing environment variables: ${names.join(', ')}`)
}
