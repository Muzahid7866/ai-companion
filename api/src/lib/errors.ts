/** Every status and code pair allowed by docs/api.md. */
const STATUS = {
  INVALID_INPUT: 400,
  UNAUTHORIZED: 401,
  NOT_FOUND: 404,
  EMAIL_TAKEN: 409,
  TOO_LARGE: 413,
  LIMIT: 429,
  PROVIDER_DOWN: 503,
} as const

export type ErrorCode = keyof typeof STATUS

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
