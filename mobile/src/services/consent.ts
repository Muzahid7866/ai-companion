export type ConsentKind = 'chat' | 'voice'
type Vault = { read(): Promise<string | null>; save(value: string): Promise<void> }
type Accepted = { account: string; kinds: ConsentKind[] }

const maxAccounts = 10
const isAccepted = (value: unknown): value is Accepted => {
  const row = value as Accepted | null
  return !!row && typeof row.account === 'string' && Array.isArray(row.kinds)
}

/** Remembers, for each account on this device, which AI notices the user accepted. */
export function createConsent(vault: Vault) {
  // Covers this app run when storage fails, so the user is not asked for every message.
  const session = new Set<string>()
  let last: Promise<unknown> = Promise.resolve()

  async function load(): Promise<Accepted[]> {
    try {
      const value: unknown = JSON.parse(await vault.read() ?? '[]')
      return Array.isArray(value) ? value.filter(isAccepted) : []
    } catch { return [] }
  }
  // One change at a time, so two quick changes cannot overwrite each other.
  function update(change: (rows: Accepted[]) => Accepted[]) {
    const next = last.then(async () => vault.save(JSON.stringify(change(await load()).slice(0, maxAccounts))))
    last = next.catch(() => {})
    return last
  }

  return {
    async has(account: string, kind: ConsentKind) {
      if (session.has(kind + ':' + account)) return true
      await last
      return (await load()).some(row => row.account === account && row.kinds.includes(kind))
    },
    async accept(account: string, kind: ConsentKind) {
      session.add(kind + ':' + account)
      await update(rows => {
        const kinds = rows.find(row => row.account === account)?.kinds ?? []
        return [{ account, kinds: [...new Set([...kinds, kind])] }, ...rows.filter(row => row.account !== account)]
      })
    },
    /** After account deletion, so a new account with the same email is asked again. */
    async forget(account: string) {
      session.delete('chat:' + account)
      session.delete('voice:' + account)
      await update(rows => rows.filter(row => row.account !== account))
    },
  }
}
