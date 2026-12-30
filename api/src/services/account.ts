import type { Pool } from 'pg'
import { listFocus, type FocusSession } from '../db/focus.ts'
import { listGoals, type Goal } from '../db/goals.ts'
import { listHabits, type HabitWithDays } from '../db/habits.ts'
import { listMemories, type Note } from '../db/memories.ts'
import { allMessages, type FoundMessage } from '../db/messages.ts'
import { listMoods, type Mood } from '../db/moods.ts'
import { transaction } from '../db/pool.ts'
import { findProfile } from '../db/profiles.ts'
import { findReplySettings, updateReplySettings } from '../db/settings.ts'
import { findUsageToday, type UsageLimits } from '../db/usage.ts'
import { ApiError } from '../lib/errors.ts'
import type { ReplySettings } from '../providers/ai/port.ts'
import { toProfile, type Profile } from './profile.ts'

type Allowance = { used: number; limit: number }
export type Usage = { chatCalls: Allowance; voiceSeconds: Allowance; resetsAt: string }
export type Export = {
  exportedAt: string
  profile: Profile
  settings: ReplySettings
  messages: FoundMessage[]
  notes: Note[]
  moods: Mood[]
  goals: Goal[]
  habits: HabitWithDays[]
  focus: FocusSession[]
}
export type AccountService = ReturnType<typeof createAccountService>

/** The account was deleted after the session check. */
function present<T>(value: T | undefined): T {
  if (value === undefined) throw new ApiError('UNAUTHORIZED', 'Sign in again')
  return value
}

export function createAccountService(pool: Pool, limits: UsageLimits) {
  return {
    async settings(ownerId: string): Promise<ReplySettings> {
      return present(await findReplySettings(pool, ownerId))
    },

    async saveSettings(ownerId: string, settings: ReplySettings): Promise<ReplySettings> {
      return present(await updateReplySettings(pool, ownerId, settings))
    },

    async usage(ownerId: string): Promise<Usage> {
      const { chatCalls, voiceSeconds, resetsAt } = await findUsageToday(pool, ownerId)
      return {
        chatCalls: { used: chatCalls, limit: limits.chatCalls },
        voiceSeconds: { used: voiceSeconds, limit: limits.voiceSeconds },
        resetsAt: resetsAt.toISOString(),
      }
    },

    /** Everything the user wrote or received. Passwords, sessions and ids of other people are not in it. */
    exportAll(ownerId: string): Promise<Export> {
      return transaction(pool, async client => {
        // One snapshot, so a change made meanwhile cannot leave the copy half old and half new.
        await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY')
        return {
          exportedAt: new Date().toISOString(),
          profile: toProfile(await findProfile(client, ownerId)),
          settings: present(await findReplySettings(client, ownerId)),
          messages: await allMessages(client, ownerId),
          notes: await listMemories(client, ownerId),
          moods: await listMoods(client, ownerId, '0001-01-01', '9999-12-31'),
          goals: await listGoals(client, ownerId),
          habits: await listHabits(client, ownerId, '9999-12-31'),
          focus: await listFocus(client, ownerId, '0001-01-01', '9999-12-31'),
        }
      })
    },
  }
}
