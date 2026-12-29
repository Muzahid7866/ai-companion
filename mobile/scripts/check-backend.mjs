// Run against an isolated sibling checkout. No .env files or existing databases.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { readdir, readFile } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import { test } from 'node:test'
import { createApi, ApiError } from '../src/services/api.ts'
import { createApp } from '../../../companion-api/api/src/app.ts'
import { createPool } from '../../../companion-api/api/src/db/pool.ts'
import { mockAiProvider, mockDownAiProvider } from '../../../companion-api/api/src/providers/ai/mock.ts'
import { mockSpeechProvider } from '../../../companion-api/api/src/providers/speech/mock.ts'

const migrations = new URL('../../../companion-api/db/migrations/', import.meta.url)
const password = 'SyntheticDemo123'
const failed = status => error => error instanceof ApiError && error.status === status

function sample(seconds) {
  const box = (type, body) => {
    const header = Buffer.alloc(8)
    header.writeUInt32BE(body.length + 8)
    header.write(type, 4)
    return Buffer.concat([header, body])
  }
  const header = Buffer.alloc(100)
  header.writeUInt32BE(1000, 12)
  header.writeUInt32BE(seconds * 1000, 16)
  return new Blob([box('ftyp', Buffer.from('M4A \0\0\0\0isomM4A ')),
    box('moov', box('mvhd', header)), box('mdat', Buffer.alloc(1024))], { type: 'audio/mp4' })
}

test('mobile adapter with Express, PostgreSQL 16 and mock providers', async () => {
  const secret = randomUUID()
  const docker = (...args) => execFileSync('docker', args, {
    encoding: 'utf8', timeout: 30000, env: { ...process.env, POSTGRES_PASSWORD: secret },
  }).trim()
  const id = docker('run', '-d', '--rm', '--pull=never', '--tmpfs', '/var/lib/postgresql/data',
    '-e', 'POSTGRES_PASSWORD', '-p', '127.0.0.1::5432', 'postgres:16')
  assert.match(id, /^[a-f0-9]{64}$/)
  try {
    const port = docker('port', id, '5432/tcp').match(/^127\.0\.0\.1:(\d+)$/)?.[1]
    assert.ok(port)
    const pool = createPool('postgresql://postgres:' + secret + '@127.0.0.1:' + port + '/postgres')
    const servers = []
    async function listen(ai) {
      const app = createApp(pool, { SESSION_TTL_HOURS: 24, LOGIN_MAX_ATTEMPTS: 5, LOGIN_WINDOW_MINUTES: 15 },
        { ai, speech: mockSpeechProvider })
      const server = app.listen(0, '127.0.0.1')
      servers.push(server)
      await once(server, 'listening')
      return 'http://127.0.0.1:' + server.address().port
    }
    try {
      for (let i = 0; ; i++) {
        try { await pool.query('SELECT 1'); break }
        catch { if (i >= 60) throw new Error('Test database did not start'); await wait(250) }
      }
      for (const name of (await readdir(migrations)).filter(n => n.endsWith('.sql')).sort()) {
        await pool.query(await readFile(new URL(name, migrations), 'utf8'))
      }
      const base = await listen(mockAiProvider)
      const guest = createApi(base, () => undefined)
      const email = 'first@example.test'
      const first = await guest.register(email, password)
      const second = await guest.register('second@example.test', password)
      const a = createApi(base, () => first.token)
      const b = createApi(base, () => second.token)
      await assert.rejects(guest.login(email, password + 'x'), failed(401))
      await assert.rejects(a.removeAccount(password + 'x'), e => failed(403)(e) && e.code === 'WRONG_PASSWORD')
      const note = await a.addNote('Keys %_ top drawer')
      assert.deepEqual((await a.notes('KEYS %_')).items, [note])
      assert.deepEqual((await b.notes()).items, [])
      await assert.rejects(b.deleteNote(note.id), failed(404))
      await assert.rejects(b.chat('coach', 'Hello', note.id), failed(404))
      const turn = await a.chat('companion', 'Aaj kya karun?', note.id)
      const again = await guest.login(email, password)
      const reopened = createApi(base, () => again.token)
      assert.deepEqual((await reopened.messages('companion')).items, [turn.user, turn.assistant])
      assert.deepEqual((await b.messages('companion')).items, [])
      const down = createApi(await listen(mockDownAiProvider), () => first.token)
      await assert.rejects(down.chat('coach', 'Test'), failed(503))
      await assert.rejects(a.voice('coach', sample(31)), failed(400))
      assert.deepEqual((await a.messages('coach')).items, [])
      const voice = await a.voice('coach', sample(3), note.id)
      assert.ok(Buffer.from(voice.audioBase64, 'base64').length > 0)
      await a.clearChat('companion')
      assert.deepEqual((await reopened.messages('companion')).items, [])
      assert.deepEqual((await reopened.messages('coach')).items, [voice.user, voice.assistant])
      await a.deleteNote(note.id)
      assert.deepEqual((await reopened.notes()).items, [])
      await a.logout()
      await assert.rejects(a.notes(), failed(401))
      await reopened.addNote('Cascade test')
      await reopened.removeAccount(password)
      await assert.rejects(reopened.notes(), failed(401))
      await assert.rejects(guest.login(email, password), failed(401))
      assert.deepEqual((await b.notes()).items, [])
      for (const table of ['memories', 'messages', 'usage_daily']) {
        assert.equal((await pool.query('SELECT 1 FROM ' + table)).rowCount, 0)
      }
    } finally {
      for (const server of servers) server.close()
      await pool.end()
    }
  } finally { docker('stop', '-t', '2', id) }
})
