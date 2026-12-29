import type { Pool } from 'pg'
import {
  countGoalsForInsert, countStepsForInsert, deleteGoal, deleteStep, findGoal, insertGoal, insertStep, listGoals,
  updateGoal, updateStep, type Goal, type GoalChange, type GoalStatus, type NewGoal, type StepChange,
} from '../db/goals.ts'
import { transaction } from '../db/pool.ts'
import { ApiError } from '../lib/errors.ts'

/** Contract 0.4 limits. */
export const MAX_GOALS = 100
export const MAX_STEPS = 20

export type GoalService = ReturnType<typeof createGoalService>

export function createGoalService(pool: Pool) {
  const required = <T>(value: T | undefined | false, what = 'Goal'): T => {
    if (value === undefined || value === false) throw new ApiError('NOT_FOUND', `${what} not found`)
    return value
  }
  const load = async (ownerId: string, id: string): Promise<Goal> => required(await findGoal(pool, ownerId, id))

  return {
    list(ownerId: string, status?: GoalStatus): Promise<Goal[]> {
      return listGoals(pool, ownerId, status)
    },

    async create(ownerId: string, goal: NewGoal): Promise<Goal> {
      const id = await transaction(pool, async client => {
        const count = await countGoalsForInsert(client, ownerId)
        if (count === undefined) throw new ApiError('UNAUTHORIZED', 'Sign in again')
        if (count >= MAX_GOALS) throw new ApiError('LIMIT', `You can keep up to ${MAX_GOALS} goals`)
        return insertGoal(client, ownerId, goal)
      })
      return load(ownerId, id)
    },

    async change(ownerId: string, id: string, change: GoalChange): Promise<Goal> {
      required(await updateGoal(pool, ownerId, id, change))
      return load(ownerId, id)
    },

    async remove(ownerId: string, id: string): Promise<void> {
      required(await deleteGoal(pool, ownerId, id))
    },

    async addStep(ownerId: string, goalId: string, text: string): Promise<Goal> {
      await transaction(pool, async client => {
        const count = required(await countStepsForInsert(client, ownerId, goalId))
        if (count >= MAX_STEPS) throw new ApiError('LIMIT', `A goal can have up to ${MAX_STEPS} steps`)
        await insertStep(client, goalId, text)
      })
      return load(ownerId, goalId)
    },

    async changeStep(ownerId: string, goalId: string, id: string, change: StepChange): Promise<Goal> {
      required(await updateStep(pool, ownerId, goalId, id, change), 'Step')
      return load(ownerId, goalId)
    },

    async removeStep(ownerId: string, goalId: string, id: string): Promise<Goal> {
      required(await deleteStep(pool, ownerId, goalId, id), 'Step')
      return load(ownerId, goalId)
    },
  }
}
