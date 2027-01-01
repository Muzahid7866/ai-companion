// Run against an isolated sibling checkout. No .env files or existing databases.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { readdir, readFile } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import { test } from 'node:test'
import { createApi, ApiError } from '../src/services/api.ts'
import { localDay } from '../src/services/moods.ts'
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
      assert.deepEqual((await reopened.notes('top drawer')).items, [note])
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
      assert.deepEqual((await reopened.notes('top drawer')).items, [])
      assert.deepEqual((await reopened.messages('coach')).items, [voice.user, voice.assistant])

      // Contract 0.4
      const today = localDay()
      const kept = await a.addNote('Office wifi', 'work')
      assert.deepEqual(await a.changeNote(kept.id, { pinned: true }), { ...kept, pinned: true })
      const goal = await a.addGoal({ title: 'Get a job', details: '', targetDate: '2027-03-31', steps: ['Resume'] })
      assert.equal((await a.changeStep(goal.id, goal.steps[0].id, { done: true })).steps[0].done, true)
      const extra = (await a.addStep(goal.id, 'Apply')).steps[1]
      assert.equal((await a.deleteStep(goal.id, extra.id)).steps.length, 1)
      await assert.rejects(b.changeGoal(goal.id, { title: 'Mine' }), failed(404))
      const asked = await a.chat('coach', 'What next?', undefined, goal.id)
      assert.ok((await a.voice('coach', sample(3), undefined, goal.id)).assistant)
      assert.equal((await a.changeMessage('coach', asked.assistant.id, { feedback: 'up' })).feedback, 'up')
      await a.changeMessage('coach', asked.user.id, { starred: true })
      assert.deepEqual((await a.searchMessages('coach', 'what NEXT', true)).items.map(m => m.id), [asked.user.id])
      const before = await a.messages('coach', asked.user.id)
      assert.deepEqual([before.items.length, before.hasMore], [2, false])
      await a.deleteMessage('coach', asked.user.id)
      assert.equal((await a.changeGoal(goal.id, { status: 'done' })).status, 'done')
      assert.equal((await a.goals()).items.length, 1)
      assert.equal((await a.saveMood(today, 4, 'Accha din')).support, null)
      assert.match((await a.saveMood(today, 1, 'I want to die')).support, /14416/)
      assert.equal((await a.moods(today, today)).items[0].mood, 1)
      assert.equal((await a.moodSummary(today)).streak, 1)
      const style = { replyLength: 'long', replyLanguage: 'Hinglish', replyTone: 'direct' }
      assert.deepEqual(await a.saveSettings(style), style)
      assert.deepEqual(await a.settings(), style)
      assert.ok((await a.usage()).chatCalls.used >= 4)
      assert.equal((await a.exportData()).goals.length, 1)

      // Contract 0.5
      const pieces = []
      const live = await a.chat('companion', 'Remember that keys are upstairs', undefined, undefined, text => pieces.push(text))
      assert.ok(pieces.length > 2)
      assert.equal(pieces.join(''), live.assistant.text)
      assert.equal(live.suggestion, 'keys are upstairs')
      assert.deepEqual((await a.messages('companion')).items, [live.user, live.assistant])
      await assert.rejects(down.chat('coach', 'Test', undefined, undefined, () => {}), failed(503))
      await a.clearChat('companion')

      // Contract 0.6
      const habit = await a.addHabit({ title: 'Walk', icon: 'walk' })
      await a.markHabit(habit.id, today, true)
      const [kept6] = (await a.habits(today)).items
      assert.deepEqual([kept6.id, kept6.streak, kept6.best, kept6.total, kept6.week.at(-1)], [habit.id, 1, 1, 1, true])
      assert.equal((await a.changeHabit(habit.id, { title: 'Walk 20 minutes' })).title, 'Walk 20 minutes')
      await assert.rejects(b.markHabit(habit.id, today, true), failed(404))
      await a.saveFocus(today, 25)
      assert.deepEqual((await a.focusSummary(today)).week, [0, 0, 0, 0, 0, 0, 25])
      const { current } = await a.review(today, -new Date().getTimezoneOffset())
      assert.deepEqual([current.habitsDone, current.focusMinutes, current.goalsDone, current.checkIns], [1, 25, 1, 1])
      assert.equal((await b.review(today, 0)).current.habitsDone, 0)
      await a.markHabit(habit.id, today, false)
      assert.equal((await a.habits(today)).items[0].total, 0)
      await a.deleteHabit(habit.id)

      await a.deleteMood(today)
      await a.deleteGoal(goal.id)
      const third = await guest.login(email, password)
      assert.equal((await a.signIns()).items.length, 3)
      await a.endSignIn((await a.signIns()).items[0].id)
      await assert.rejects(createApi(base, () => third.token).notes(), failed(401))
      await assert.rejects(b.changePassword(password + 'x', password + 'y'), failed(403))
      await b.changePassword(password, password + 'y')
      await b.endOtherSignIns()
      await guest.login('second@example.test', password + 'y')

      await a.logout()
      await assert.rejects(a.notes(), failed(401))
      await reopened.addNote('Cascade test')
      await reopened.saveMood(today, 3, 'New check-in')
      const cascadeGoal = await reopened.addGoal({ title: 'Read', details: '', targetDate: null, steps: ['Pick a book'] })
      const cascadeHabit = await reopened.addHabit({ title: 'Stretch', icon: 'exercise' })
      await reopened.markHabit(cascadeHabit.id, today, true)
      const otherNote = await b.addNote('Separate account')
      const owner = (await pool.query('SELECT id FROM users WHERE email = $1', [email])).rows[0].id
      const owned = ['sessions', 'memories', 'messages', 'usage_daily', 'moods', 'goals', 'habits', 'focus_sessions']
      for (const table of owned) {
        assert.ok((await pool.query('SELECT 1 FROM ' + table + ' WHERE owner_id = $1', [owner])).rowCount, table)
      }
      await reopened.removeAccount(password)
      await assert.rejects(reopened.notes(), failed(401))
      await assert.rejects(guest.login(email, password), failed(401))
      assert.deepEqual((await b.notes()).items, [otherNote])
      for (const table of owned) {
        assert.equal((await pool.query('SELECT 1 FROM ' + table + ' WHERE owner_id = $1', [owner])).rowCount, 0, table)
      }
      assert.equal((await pool.query('SELECT 1 FROM users WHERE id = $1', [owner])).rowCount, 0)
      assert.equal((await pool.query('SELECT 1 FROM goal_steps WHERE goal_id = $1', [cascadeGoal.id])).rowCount, 0)
      assert.equal((await pool.query('SELECT 1 FROM habit_days WHERE habit_id = $1', [cascadeHabit.id])).rowCount, 0)
    } finally {
      for (const server of servers) server.close()
      await pool.end()
    }
  } finally { docker('stop', '-t', '2', id) }
})
