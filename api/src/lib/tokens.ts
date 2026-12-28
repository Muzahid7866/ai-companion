import { createHash, randomBytes } from 'node:crypto'

export function createToken(): string {
  return randomBytes(32).toString('base64url')
}

/** Only this digest is stored. The token itself is returned to the client once. */
export function digestToken(token: string): Buffer {
  return createHash('sha256').update(token).digest()
}
