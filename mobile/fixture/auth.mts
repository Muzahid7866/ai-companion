// Loopback-only development fixture. Fictional accounts disappear on shutdown.
import { durationSeconds, makeWorkspace, workspace } from './workspace.mts'
import { createServer } from 'node:http'
import { setTimeout as wait } from 'node:timers/promises'
import type { Turn } from '../src/types/contract.ts'
import { randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'
import { emailError, passwordError } from '../src/services/validation.ts'
import { blankDetails, cleanDetails, validDetails, type Entry, type ProfileData } from '../src/services/profile.ts'

export function fixture(now = Date.now, fault = '', admin?: { email: string; password: string }) {
  const accounts = new Map<string, { salt: string, hash: Buffer, space: ReturnType<typeof makeWorkspace>, profile: ProfileData }>()
  const sessions = new Map<string, { email: string, expires: number, id: string, createdAt: string }>()
  const contacts = new Map<string, Entry>()
  function registered(p: ProfileData): Entry {
    return { id: p.id, email: p.email, createdAt: p.createdAt, source: 'registered', ...cleanDetails(p) }
  }

  function create(email: string, password: string, role: ProfileData['role']) {
    const salt = randomUUID()
    const profile = { ...blankDetails(), email, role, id: randomUUID(), createdAt: new Date(now()).toISOString() }
    accounts.set(email, { space: makeWorkspace(), salt, hash: scryptSync(password, salt, 32), profile })
  }
  // Only the process owner can provision a local demo administrator.
  if (admin) {
    if (emailError(admin.email) || passwordError(admin.password)) throw new Error('Invalid fixture administrator')
    create(admin.email.trim().toLowerCase(), admin.password, 'admin')
  }

  function matches(email: string, password: string) {
    const record = accounts.get(email)
    return record && timingSafeEqual(record.hash, scryptSync(password, record.salt, 32))
  }

  return createServer(async (req, res) => {
    function send(status: number, body?: object) {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(body))
    }
    function fail(status: number, code: string) {
      send(status, { error: { code, message: code } })
    }
    const route = req.method + ' ' + req.url
    /** Sends a finished turn word by word, one JSON object per line. */
    async function sendTurn(status: number, body?: object) {
      if (status !== 201 || !body) return send(status, body)
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' })
      for (const text of (body as Turn).assistant.text.split(/(?<= )/)) {
        res.write(JSON.stringify({ type: 'text', text }) + '\n')
        await wait(60)
      }
      res.end(JSON.stringify({ type: 'done', turn: body }) + '\n')
    }
    try {
      const voice = route === 'POST /v1/voice'
      const limit = 5 * 1024 * 1024
      const chunks: Buffer[] = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > (voice ? limit + 16384 : 16384)) return fail(413, 'TOO_LARGE')
        chunks.push(chunk)
      }
      const raw = voice ? '' : Buffer.concat(chunks).toString()
      const data = raw ? JSON.parse(raw) : {}
      let duration
      if (voice) {
        const form = await new Response(Buffer.concat(chunks), {
          headers: { 'Content-Type': req.headers['content-type'] ?? '' },
        }).formData() as unknown as import('undici-types').FormData
        const audio = form.get('audio')
        if (!audio || typeof audio === 'string' || audio.type !== 'audio/mp4') return fail(400, 'INVALID_INPUT')
        if (audio.size > limit) return fail(413, 'TOO_LARGE')
        duration = durationSeconds(Buffer.from(await audio.arrayBuffer()))
        for (const key of form.keys()) {
          if (form.getAll(key).length !== 1 || !['audio','persona','memoryId','goalId'].includes(key)) return fail(400, 'INVALID_INPUT')
          if (key !== 'audio') data[key] = form.get(key)
        }
      }
      const { email, password } = data
      if (route === 'POST /v1/register' || route === 'POST /v1/login') {
        if (Object.keys(data).length !== 2 || typeof email !== 'string' || email !== email.trim()
          || emailError(email) || typeof password !== 'string' || passwordError(password))
          return fail(400, 'INVALID_INPUT')
        const owner = email.toLowerCase()
        const register = route.endsWith('/register')
        if (register) {
          if (accounts.has(owner)) return fail(409, 'EMAIL_TAKEN')
          create(owner, password, 'customer')
        } else if (!matches(owner, password)) return fail(401, 'UNAUTHORIZED')
        const token = randomUUID()
        const expires = now() + 86400000
        sessions.set(token, { email: owner, expires, id: randomUUID(), createdAt: new Date(now()).toISOString() })
        return send(register ? 201 : 200, { token, expiresAt: new Date(expires).toISOString() })
      }
      const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1] ?? ''
      const session = sessions.get(token)
      if (!session || session.expires <= now()) return fail(401, 'UNAUTHORIZED')
      const current = accounts.get(session.email)
      if (!current) return fail(401, 'UNAUTHORIZED')
      const owned = [...sessions].filter(([, item]) => item.email === session.email && item.expires > now())
      function revokeOthers() {
        for (const [key] of owned) if (key !== token) sessions.delete(key)
      }
      if (route === 'GET /v1/sessions') {
        return send(200, { items: owned.reverse().map(([key, item]) => ({
          id: item.id, createdAt: item.createdAt, expiresAt: new Date(item.expires).toISOString(), current: key === token,
        })) })
      }
      if (route === 'DELETE /v1/sessions') {
        revokeOthers()
        return send(204)
      }
      if (route.startsWith('DELETE /v1/sessions/')) {
        const target = owned.find(([, item]) => item.id === route.slice('DELETE /v1/sessions/'.length))
        if (!target) return fail(404, 'NOT_FOUND')
        sessions.delete(target[0])
        return send(204)
      }
      if (route === 'PUT /v1/me/password') {
        const { currentPassword, newPassword } = data
        if (Object.keys(data).length !== 2 || typeof currentPassword !== 'string' ||
          typeof newPassword !== 'string' || passwordError(newPassword)) return fail(400, 'INVALID_INPUT')
        if (!matches(session.email, currentPassword)) return fail(403, 'WRONG_PASSWORD')
        const salt = randomUUID()
        current.hash = scryptSync(newPassword, salt, 32)
        current.salt = salt
        revokeOthers()
        return send(204)
      }
      if (route === 'GET /v1/me/export') {
        const { settings, notes, moods, goals, habits, focus, companion, coach } = current.space
        const messages = [...companion.map(m => ({ ...m, persona: 'companion' })),
          ...coach.map(m => ({ ...m, persona: 'coach' }))].sort((a,b) => a.createdAt.localeCompare(b.createdAt))
        return send(200, { exportedAt: new Date(now()).toISOString(), profile: current.profile,
          settings, messages, notes, moods, goals, habits, focus })
      }
      if (route === 'GET /v1/me') return send(200, current.profile)
      if (route === 'PUT /v1/me') {
        if (!validDetails(data) || Object.keys(data).some(key => !['name', 'phone', 'city', 'language'].includes(key))) {
          return fail(400, 'INVALID_INPUT')
        }
        current.profile = { ...current.profile, ...cleanDetails(data) }
        return send(200, current.profile)
      }
      const url = new URL(req.url!, 'http://localhost')
      if (url.pathname.startsWith('/v1/admin/') && current.profile.role !== 'admin') return fail(403, 'FORBIDDEN')
      if (route === 'POST /v1/admin/customers') {
        if (typeof email !== 'string' || email.length > 254 || emailError(email) || email !== email.trim()
          || !validDetails(data) || !data.name || Object.keys(data).length !== 5) return fail(400, 'INVALID_INPUT')
        const address = email.toLowerCase()
        if (accounts.has(address) || [...contacts.values()].some(p => p.email === address)) return fail(409, 'EMAIL_TAKEN')
        const entry: Entry = { ...cleanDetails(data), email: address, id: randomUUID(),
          createdAt: new Date(now()).toISOString(), source: 'manual' }
        contacts.set(entry.id, entry)
        return send(201, entry)
      }
      const customerId = /^PUT \/v1\/admin\/customers\/([\da-f-]+)$/.exec(route)?.[1]
      if (customerId) {
        if (!validDetails(data) || Object.keys(data).length !== 4) return fail(400, 'INVALID_INPUT')
        const contact = contacts.get(customerId)
        if (contact) {
          if (!data.name) return fail(400, 'INVALID_INPUT')
          Object.assign(contact, cleanDetails(data))
          return send(200, contact)
        }
        const target = [...accounts.values()].find(a => a.profile.role === 'customer' && a.profile.id === customerId)
        if (!target) return fail(404, 'NOT_FOUND')
        Object.assign(target.profile, cleanDetails(data))
        return send(200, registered(target.profile))
      }
      if (req.method === 'GET' && url.pathname === '/v1/admin/customers') {
        const params = url.searchParams
        const q = (params.get('q') ?? '').trim().toLowerCase()
        const start = params.get('offset') ?? '0'
        if (q.length > 100 || !/^\d{1,8}$/.test(start) ||
          [...params.keys()].some(k => !['offset', 'q'].includes(k) || params.getAll(k).length !== 1)) {
          return fail(400, 'INVALID_INPUT')
        }
        const offset = Number(start)
        const all = Array.from(accounts.values(), a => a.profile).filter(p => p.role === 'customer')
          .map(registered).concat([...contacts.values()]).reverse().sort((a,b) => b.createdAt.localeCompare(a.createdAt))
        const results = all.filter(p => [p.name, p.email, p.phone, p.city].some(t => t.toLowerCase().includes(q)))
        const items = results.slice(offset, offset + 20)
        return send(200, { items, offset, total: all.length, matching: results.length })
      }
      if (route === 'DELETE /v1/session') {
        if (raw) return fail(400, 'INVALID_INPUT')
        sessions.delete(token)
      } else if (route === 'DELETE /v1/me') {
        if (Object.keys(data).length !== 1 || typeof password !== 'string' || passwordError(password))
          return fail(400, 'INVALID_INPUT')
        if (!matches(session.email, password)) return fail(403, 'WRONG_PASSWORD')
        accounts.delete(session.email)
        for (const [id, other] of sessions) if (other.email === session.email) sessions.delete(id)
      } else return workspace(accounts.get(session.email)!.space, req.method!, new URL(req.url!, 'http://localhost'), data, duration,
        route === 'POST /v1/chat/stream' ? sendTurn : send, fail, fault)
      send(204)
    } catch { fail(400, 'INVALID_INPUT') }
  })
}

if (import.meta.main) {
  const password = process.env.COMPANION_DEMO_ADMIN_PASSWORD
  delete process.env.COMPANION_DEMO_ADMIN_PASSWORD
  const admin = password ? { email: 'admin@example.test', password } : undefined
  fixture(Date.now, process.env.FIXTURE_FAULT, admin).listen(3001, '127.0.0.1', () =>
    console.info('Development fixture on 127.0.0.1:3001. Fictional data only.'))
}
