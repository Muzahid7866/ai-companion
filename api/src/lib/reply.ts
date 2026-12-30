/** The model may end a reply with this marker and one fact worth saving. The user never sees it. */
export const REMEMBER = '<<remember>>'
const MAX_NOTE = 500

export type Reply = { text: string; suggestion?: string }

/** Splits a finished model answer into the visible reply and the note it suggests, if any. */
export function parseReply(raw: string): Reply {
  const at = raw.indexOf(REMEMBER)
  if (at < 0) return { text: raw.trim() }
  const text = raw.slice(0, at).trim()
  const [line = ''] = raw.slice(at + REMEMBER.length).trim().split('\n')
  const suggestion = line.trim()
  return suggestion && [...suggestion].length <= MAX_NOTE && !suggestion.includes('\0') ? { text, suggestion } : { text }
}

/**
 * Passes on streamed text as soon as it is safe to show. It holds back trailing spaces and anything
 * that could be the start of the marker, so the pieces always add up to a prefix of parseReply().text.
 */
export function visibleText(emit: (text: string) => void): (piece: string) => void {
  let raw = ''
  let sent = 0
  return piece => {
    raw += piece
    const start = raw.trimStart()
    let end = start.indexOf(REMEMBER)
    if (end < 0) {
      end = start.length
      for (let size = Math.min(REMEMBER.length - 1, end); size > 0; size--) {
        if (start.endsWith(REMEMBER.slice(0, size))) { end -= size; break }
      }
    }
    end = start.slice(0, end).trimEnd().length
    if (end <= sent) return
    // Never cut an emoji in half.
    const last = start.charCodeAt(end - 1)
    if (last >= 0xd800 && last <= 0xdbff) end--
    if (end <= sent) return
    emit(start.slice(sent, end))
    sent = end
  }
}
