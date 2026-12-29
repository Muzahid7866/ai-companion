import type { RequestHandler } from 'express'
import { z } from 'zod'
import { currentSession } from '../middleware/auth.ts'
import { pathId } from '../middleware/params.ts'
import type { AuthService } from '../services/auth.ts'

// Length counts characters rather than UTF-16 units, matching the mobile form.
const password = z.string().refine(value => {
  const length = [...value].length
  return length >= 12 && length <= 128 && value === value.trim()
})

export const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password,
}).strict()

export const passwordSchema = z.object({ password }).strict()

export const passwordChangeSchema = z.object({ currentPassword: password, newPassword: password }).strict()
  .refine(value => value.currentPassword !== value.newPassword)

type Credentials = z.output<typeof credentialsSchema>
type PasswordChange = z.output<typeof passwordChangeSchema>
type PasswordOnly = z.output<typeof passwordSchema>

export function createAuthController(auth: AuthService) {
  const register: RequestHandler = async (req, res) => {
    const { email, password } = req.body as Credentials
    res.status(201).json(await auth.register(email, password))
  }

  const login: RequestHandler = async (req, res) => {
    const { email, password } = req.body as Credentials
    res.json(await auth.login(email, password))
  }

  const logout: RequestHandler = async (_req, res) => {
    await auth.logout(currentSession(res))
    res.status(204).end()
  }

  const sessions: RequestHandler = async (_req, res) => {
    res.json({ items: await auth.sessions(currentSession(res)) })
  }

  const endSession: RequestHandler = async (req, res) => {
    await auth.endSession(currentSession(res), pathId(req, 'Session'))
    res.status(204).end()
  }

  const endOtherSessions: RequestHandler = async (_req, res) => {
    await auth.endOtherSessions(currentSession(res))
    res.status(204).end()
  }

  const changePassword: RequestHandler = async (req, res) => {
    const { currentPassword, newPassword } = req.body as PasswordChange
    await auth.changePassword(currentSession(res), currentPassword, newPassword)
    res.status(204).end()
  }

  const deleteAccount: RequestHandler = async (req, res) => {
    const { password } = req.body as PasswordOnly
    await auth.deleteAccount(currentSession(res), password)
    res.status(204).end()
  }

  return { register, login, logout, sessions, endSession, endOtherSessions, changePassword, deleteAccount }
}
