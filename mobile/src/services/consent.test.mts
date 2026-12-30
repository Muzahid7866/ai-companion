import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createConsent } from './consent.ts'

function vault(value: string | null = null) {
  return { value, read: async function () { return this.value }, save: async function (next: string) { this.value = next } }
}

test('each account accepts chat and voice separately, and it survives a restart', async () => {
  const store = vault()
  const first = createConsent(store)
  assert.equal(await first.has('a@example.test', 'chat'), false)
  await first.accept('a@example.test', 'chat')
  const restarted = createConsent(store)
  assert.equal(await restarted.has('a@example.test', 'chat'), true)
  assert.equal(await restarted.has('a@example.test', 'voice'), false)
  assert.equal(await restarted.has('b@example.test', 'chat'), false)
  await Promise.all([restarted.accept('a@example.test', 'voice'), restarted.accept('b@example.test', 'chat')])
  const again = createConsent(store)
  for (const [account, kind] of [['a@example.test', 'chat'], ['a@example.test', 'voice'], ['b@example.test', 'chat']] as const) {
    assert.equal(await again.has(account, kind), true)
  }
})

test('deleting an account forgets only its own answers', async () => {
  const store = vault()
  const consent = createConsent(store)
  await consent.accept('a@example.test', 'chat')
  await consent.accept('b@example.test', 'chat')
  await consent.forget('a@example.test')
  assert.equal(await consent.has('a@example.test', 'chat'), false)
  assert.equal(await createConsent(store).has('b@example.test', 'chat'), true)
})

test('unreadable or failing storage asks again and never counts as accepted', async () => {
  for (const bad of ['{', 'null', '[null,{"account":1}]', '{"account":"a@example.test"}']) {
    assert.equal(await createConsent(vault(bad)).has('a@example.test', 'chat'), false)
  }
  const broken = { read: async () => { throw new Error('locked') }, save: async () => { throw new Error('locked') } }
  const consent = createConsent(broken)
  assert.equal(await consent.has('a@example.test', 'chat'), false)
  await consent.accept('a@example.test', 'chat')
  assert.equal(await consent.has('a@example.test', 'chat'), true, 'kept for this run')
  assert.equal(await createConsent(broken).has('a@example.test', 'chat'), false)
})
