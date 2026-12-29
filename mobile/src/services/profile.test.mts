import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { fixture } from '../../fixture/auth.mts'
import { createApi } from './api.ts'
import { blankDetails, detailsError, initials } from './profile.ts'

test('optional profile fields support Hindi and validate lengths and phone numbers', () => {
  const base = blankDetails()
  assert.equal(detailsError({ ...base, name: 'आरव', city: 'मुंबई', phone: '+91 00000 00000' }), '')
  assert.ok(detailsError({ ...base, phone: 'bad input' }))
  assert.ok(detailsError({ ...base, city: 'x'.repeat(81) }))
  assert.equal(initials('Riya Singh', ''), 'RS')
  assert.equal(initials('', 'test@example.test'), 'T')
})

test('server controls roles, customer isolation, directory search and account removal', async t => {
  const admin = { email: 'staff@example.test', password: 'Synthetic-test-123' }
  const server = fixture(Date.now, '', admin).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const addr = server.address()
  assert.ok(addr && typeof addr !== 'string')
  const base = 'http://127.0.0.1:' + addr.port
  const guest = createApi(base, () => undefined)
  const client = (token: string) => createApi(base, () => token)
  const staff = client((await guest.login(admin.email, admin.password)).token)
  assert.equal((await staff.profile()).role, 'admin')
  assert.equal((await staff.customers()).total, 0)
  await assert.rejects(guest.customers(), { status: 401 })
  const email = 'riya@example.test'
  const { token } = await guest.register(email, admin.password)
  const a = client(token)
  const b = client((await guest.register('other@example.test', admin.password)).token)
  assert.equal((await a.profile()).role, 'customer')
  await assert.rejects(a.customers(), { status: 403 })
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }
  for (const extra of [{ role: 'admin' }, { email: admin.email }, { id: 'other' }, { phone: 'abc' }]) {
    const res = await fetch(base + '/v1/me', { method: 'PUT', headers, body: JSON.stringify({ ...blankDetails(), ...extra }) })
    assert.equal(res.status, 400)
  }
  const saved = await a.saveProfile({ name: ' Riya Singh ', language: 'Hinglish', phone: '+91 00000 00000', city: 'Delhi' })
  assert.equal(saved.name, 'Riya Singh')
  assert.equal((await b.profile()).name, '')
  await a.addNote('Private test')
  await a.chat('coach', 'Private test')
  const page = await staff.customers('DELHI')
  assert.equal(page.total, 2)
  assert.equal(page.matching, 1)
  assert.equal(page.items[0].email, email)
  assert.deepEqual(Object.keys(page.items[0]).sort(), ['city','createdAt','email','id','language','name','phone'])
  assert.equal((await staff.customers('', 1)).items.length, 1)
  assert.equal((await staff.customers('nobody')).matching, 0)
  await a.logout()
  await assert.rejects(a.profile(), { status: 401 })
  const signedIn = client((await guest.login(email, admin.password)).token)
  assert.deepEqual(await signedIn.profile(), saved)
  await signedIn.removeAccount(admin.password)
  assert.equal((await staff.customers()).total, 1)
  const recycled = client((await guest.register(email, admin.password)).token)
  assert.equal((await recycled.profile()).name, '')
  await staff.logout()
  await assert.rejects(staff.customers(), { status: 401 })
})
