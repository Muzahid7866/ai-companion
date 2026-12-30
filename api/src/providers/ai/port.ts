export type Persona = 'companion' | 'coach'
export type ChatMessage = { role: 'user' | 'assistant'; text: string }

/** How the user wants replies to read. */
export type ReplySettings = {
  replyLength: 'short' | 'medium' | 'long'
  /** auto follows the language of each message. */
  replyLanguage: 'auto' | 'English' | 'Hindi' | 'Hinglish'
  replyTone: 'gentle' | 'balanced' | 'direct'
}

export type ReplyRequest = {
  persona: Persona
  /** Oldest first, at most the persona's last 10 messages. */
  history: ChatMessage[]
  text: string
  /** Text of the one saved note the user selected, if any. */
  note?: string
  /** The one goal the user selected, with its steps, as plain text. */
  goal?: string
  settings: ReplySettings
}

/** Every AI provider implements this. Nothing may fall back to a paid provider automatically. */
export interface AiProvider {
  readonly name: string
  /**
   * The signal aborts when the request runs out of time; pass it to fetch so a paid call stops.
   * With onText, a provider that can stream passes on each new piece. It always resolves to the whole answer.
   */
  reply(request: ReplyRequest, signal: AbortSignal, onText?: (piece: string) => void): Promise<string>
}
