// Explicitly opt-in, isolated local demo. No backend .env or production accounts.
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { passwordError } from '../src/services/validation.ts'
import { fixture } from './auth.mts'
import { createApi } from '../src/services/api.ts'

async function promptPassword() {
  if (!process.stdin.isTTY) throw new Error('Run npm run demo:admin in an interactive terminal.')
  const quiet = new Writable({ write(_chunk, _encoding, done) { done() } })
  const terminal = createInterface({ input: process.stdin, output: quiet, terminal: true })
  try {
    while (true) {
      process.stdout.write('Choose a temporary password for admin@example.test (hidden, 12–128 characters): ')
      const value = await terminal.question('')
      process.stdout.write('\n')
      const error = passwordError(value)
      if (!error) return value
      console.info(error)
    }
  } finally { terminal.close() }
}
const password = process.env.COMPANION_DEMO_ADMIN_PASSWORD || await promptPassword()
delete process.env.COMPANION_DEMO_ADMIN_PASSWORD
const email = 'admin@example.test'
const server = fixture(Date.now, '', { email, password }).listen(3011, '127.0.0.1')
await once(server, 'listening')
const origin = 'http://127.0.0.1:3011'
const guest = createApi(origin, () => undefined)
try {
  const admin = await guest.login(email, password)
  const staff = createApi(origin, () => admin.token)
  await staff.addCustomer('sample-contact@example.test', {
    name: 'Riya Demo', phone: '', city: 'Jaipur', language: 'Hinglish',
  })
  await staff.logout()
  const customer = await guest.register('sample-account@example.test', randomUUID())
  const member = createApi(origin, () => customer.token)
  await member.saveProfile({ name: 'Arjun Demo', phone: '', city: 'Pune', language: 'Hindi' })
  await member.logout()
  console.info('Companion Demo ready on loopback port 3011. Fictional records only.')
} catch (error) {
  server.close()
  throw error
}
