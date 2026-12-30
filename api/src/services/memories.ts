import type { Pool } from 'pg'
import {
  deleteMemory, insertMemory, listMemories, updateMemory, type Category, type NewNote, type Note, type NoteChange,
} from '../db/memories.ts'
import { ApiError, ownerRequired } from '../lib/errors.ts'

export type MemoryService = ReturnType<typeof createMemoryService>

export function createMemoryService(pool: Pool) {
  return {
    save(ownerId: string, note: NewNote): Promise<Note> {
      return ownerRequired(insertMemory(pool, ownerId, note))
    },

    /** Chat already sent keeps the old wording, as with a deleted note. */
    async change(ownerId: string, id: string, change: NoteChange): Promise<Note> {
      const note = await updateMemory(pool, ownerId, id, change)
      if (!note) throw new ApiError('NOT_FOUND', 'Note not found')
      return note
    },

    list(ownerId: string, search?: string, category?: Category): Promise<Note[]> {
      return listMemories(pool, ownerId, search, category)
    },

    /** Copies of the note already sent in chat stay in the chat history (contract 0.2). */
    async remove(ownerId: string, id: string): Promise<void> {
      if (!await deleteMemory(pool, ownerId, id)) throw new ApiError('NOT_FOUND', 'Note not found')
    },
  }
}
