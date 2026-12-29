/** Every status and code pair allowed by docs/api.md (contract 0.4). */
const STATUS = {
  INVALID_INPUT: 400,
  UNAUTHORIZED: 401,
  WRONG_PASSWORD: 403,
  NOT_FOUND: 404,
  EMAIL_TAKEN: 409,
  TOO_LARGE: 413,
  LIMIT: 429,
  INTERNAL: 500,
  PROVIDER_DOWN: 503,
} as const

export type ErrorCode = keyof typeof STATUS

/** PostgreSQL refused a row because its owner no longer exists: the account was deleted meanwhile. */
function isMissingOwner(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === '23503'
}

/** Turns a write refused because the account was deleted meanwhile into any other lost session. */
export async function ownerRequired<T>(write: Promise<T>): Promise<T> {
  try {
    return await write
  } catch (error) {
    if (isMissingOwner(error)) throw new ApiError('UNAUTHORIZED', 'Sign in again')
    throw error
  }
}

/** An error whose message is safe to show to the client. */
export class ApiError extends Error {
  readonly code: ErrorCode
  readonly status: number

  constructor(code: ErrorCode, message: string) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = STATUS[code]
  }
}
