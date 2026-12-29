import type { Pool } from 'pg'
import { deleteMemory, insertMemory, listMemories, type Note } from '../db/memories.ts'
import { ApiError, isMissingOwner } from '../lib/errors.ts'

export type MemoryService = ReturnType<typeof createMemoryService>

export function createMemoryService(pool: Pool) {
  return {
    async save(ownerId: string, text: string): Promise<Note> {
      try {
        return await insertMemory(pool, ownerId, text)
      } catch (error) {
        if (isMissingOwner(error)) throw new ApiError('UNAUTHORIZED', 'Sign in again')
        throw error
      }
    },

    list(ownerId: string, search?: string): Promise<Note[]> {
      return listMemories(pool, ownerId, search)
    },

    /** Copies of the note already sent in chat stay in the chat history (contract 0.2). */
    async remove(ownerId: string, id: string): Promise<void> {
      if (!await deleteMemory(pool, ownerId, id)) throw new ApiError('NOT_FOUND', 'Note not found')
    },
  }
}
