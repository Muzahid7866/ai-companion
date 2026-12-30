import type { Persona } from '../types/contract'
export type DraftKey = Persona | 'memory'
export type Drafts = Record<DraftKey, string>
export const emptyDrafts: Drafts = { companion: '', coach: '', memory: '' }
export type Change = { key: DraftKey; text: string; previous?: string }

export function updateDraft(drafts: Drafts, change: Change) {
  // A completed request must never erase a newer draft.
  if (change.previous !== undefined && drafts[change.key] !== change.previous) return drafts
  return { ...drafts, [change.key]: change.text }
}
