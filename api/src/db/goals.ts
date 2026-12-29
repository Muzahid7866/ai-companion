import type { Pool, PoolClient } from 'pg'

type Db = Pool | PoolClient
export type GoalStatus = 'active' | 'done' | 'archived'
export type Step = { id: string; text: string; done: boolean }
export type Goal = {
  id: string
  title: string
  details: string
  status: GoalStatus
  targetDate: string | null
  createdAt: string
  completedAt: string | null
  steps: Step[]
}
export type NewGoal = { title: string; details: string; targetDate: string | null; steps: string[] }
/** A missing field stays as it is. A null target date removes it. */
export type GoalChange = {
  title?: string | undefined
  details?: string | undefined
  status?: GoalStatus | undefined
  targetDate?: string | null | undefined
}
export type StepChange = { text?: string | undefined; done?: boolean | undefined }

type Row = Omit<Goal, 'createdAt' | 'completedAt'> & { createdAt: Date; completedAt: Date | null }
const SELECT = `SELECT id, title, details, status, target_date::text AS "targetDate",
  created_at AS "createdAt", completed_at AS "completedAt",
  (SELECT coalesce(json_agg(json_build_object('id', s.id, 'text', s.body, 'done', s.done) ORDER BY s.seq), '[]')
   FROM goal_steps s WHERE s.goal_id = goals.id) AS steps
  FROM goals`
const toGoal = (row: Row): Goal =>
  ({ ...row, createdAt: row.createdAt.toISOString(), completedAt: row.completedAt?.toISOString() ?? null })

/** Active goals first, then newest first. */
export async function listGoals(db: Db, ownerId: string, status?: GoalStatus): Promise<Goal[]> {
  const { rows } = await db.query<Row>(
    `${SELECT} WHERE owner_id = $1 AND ($2::text IS NULL OR status = $2)
     ORDER BY status = 'active' DESC, goals.created_at DESC, id`,
    [ownerId, status ?? null],
  )
  return rows.map(toGoal)
}

/** Undefined when the goal does not exist or belongs to someone else. */
export async function findGoal(db: Db, ownerId: string, id: string): Promise<Goal | undefined> {
  const { rows } = await db.query<Row>(`${SELECT} WHERE id = $1 AND owner_id = $2`, [id, ownerId])
  return rows[0] && toGoal(rows[0])
}

/** Locks the owner, so parallel requests cannot both take the last place. Undefined without an owner. */
export async function countGoalsForInsert(client: PoolClient, ownerId: string): Promise<number | undefined> {
  const { rowCount } = await client.query('SELECT 1 FROM users WHERE id = $1 FOR NO KEY UPDATE', [ownerId])
  if (!rowCount) return undefined
  const { rows } = await client.query<{ n: number }>('SELECT count(*)::int AS n FROM goals WHERE owner_id = $1', [ownerId])
  return rows[0]!.n
}

export async function insertGoal(client: PoolClient, ownerId: string, goal: NewGoal): Promise<string> {
  const { rows } = await client.query<{ id: string }>(
    'INSERT INTO goals (owner_id, title, details, target_date) VALUES ($1, $2, $3, $4) RETURNING id',
    [ownerId, goal.title, goal.details, goal.targetDate],
  )
  const { id } = rows[0]!
  await client.query(
    'INSERT INTO goal_steps (goal_id, body) SELECT $1, body FROM unnest($2::text[]) WITH ORDINALITY AS t(body, place) ORDER BY place',
    [id, goal.steps],
  )
  return id
}

export async function updateGoal(db: Db, ownerId: string, id: string, change: GoalChange): Promise<boolean> {
  const { title, details, status, targetDate } = change
  const { rowCount } = await db.query(
    `UPDATE goals SET title = coalesce($3, title), details = coalesce($4, details), status = coalesce($5, status),
       target_date = CASE WHEN $6 THEN $7::date ELSE target_date END,
       completed_at = CASE WHEN coalesce($5, status) = 'done' THEN coalesce(completed_at, now()) END
     WHERE id = $1 AND owner_id = $2`,
    [id, ownerId, title ?? null, details ?? null, status ?? null, targetDate !== undefined, targetDate ?? null],
  )
  return rowCount === 1
}

export async function deleteGoal(db: Db, ownerId: string, id: string): Promise<boolean> {
  const { rowCount } = await db.query('DELETE FROM goals WHERE id = $1 AND owner_id = $2', [id, ownerId])
  return rowCount === 1
}

/** Locks the goal while a step is added. Undefined when the goal is not the owner's. */
export async function countStepsForInsert(client: PoolClient, ownerId: string, goalId: string): Promise<number | undefined> {
  const { rowCount } = await client.query(
    'SELECT 1 FROM goals WHERE id = $1 AND owner_id = $2 FOR NO KEY UPDATE', [goalId, ownerId])
  if (!rowCount) return undefined
  const { rows } = await client.query<{ n: number }>(
    'SELECT count(*)::int AS n FROM goal_steps WHERE goal_id = $1', [goalId])
  return rows[0]!.n
}

export async function insertStep(client: PoolClient, goalId: string, text: string): Promise<void> {
  await client.query('INSERT INTO goal_steps (goal_id, body) VALUES ($1, $2)', [goalId, text])
}

export async function updateStep(
  db: Db, ownerId: string, goalId: string, id: string, { text, done }: StepChange,
): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE goal_steps SET body = coalesce($4, body), done = coalesce($5, done)
     FROM goals WHERE goal_steps.id = $1 AND goal_id = $2 AND goals.id = goal_id AND owner_id = $3`,
    [id, goalId, ownerId, text ?? null, done ?? null],
  )
  return rowCount === 1
}

export async function deleteStep(db: Db, ownerId: string, goalId: string, id: string): Promise<boolean> {
  const { rowCount } = await db.query(
    `DELETE FROM goal_steps USING goals
     WHERE goal_steps.id = $1 AND goal_id = $2 AND goals.id = goal_id AND owner_id = $3`,
    [id, goalId, ownerId],
  )
  return rowCount === 1
}
