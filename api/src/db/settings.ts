import type { Pool, PoolClient } from 'pg'
import type { ReplySettings } from '../providers/ai/port.ts'

type Db = Pool | PoolClient
const COLUMNS = 'reply_length AS "replyLength", reply_language AS "replyLanguage", reply_tone AS "replyTone"'

export async function findReplySettings(db: Db, ownerId: string): Promise<ReplySettings | undefined> {
  const { rows } = await db.query<ReplySettings>(`SELECT ${COLUMNS} FROM users WHERE id = $1`, [ownerId])
  return rows[0]
}

export async function updateReplySettings(
  db: Db, ownerId: string, { replyLength, replyLanguage, replyTone }: ReplySettings,
): Promise<ReplySettings | undefined> {
  const { rows } = await db.query<ReplySettings>(
    `UPDATE users SET reply_length = $2, reply_language = $3, reply_tone = $4 WHERE id = $1 RETURNING ${COLUMNS}`,
    [ownerId, replyLength, replyLanguage, replyTone],
  )
  return rows[0]
}
