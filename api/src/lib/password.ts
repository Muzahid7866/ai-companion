import argon2 from 'argon2'

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, { type: argon2.argon2id })
}

const decoy = hashPassword('no-account-uses-this-password')

/** Without a stored hash it still does the same work, so timing does not reveal unknown emails. */
export async function verifyPassword(hash: string | undefined, password: string): Promise<boolean> {
  const matches = await argon2.verify(hash ?? await decoy, password)
  return hash !== undefined && matches
}
