export type Persona = 'companion' | 'coach'
export type ChatMessage = { role: 'user' | 'assistant'; text: string }

export type ReplyRequest = {
  persona: Persona
  /** Oldest first, at most the persona's last 10 messages. */
  history: ChatMessage[]
  text: string
  /** Text of the one saved note the user selected, if any. */
  note?: string
}

/** Every AI provider implements this. Nothing may fall back to a paid provider automatically. */
export interface AiProvider {
  readonly name: string
  /** The signal aborts when the request runs out of time; pass it to fetch so a paid call stops. */
  reply(request: ReplyRequest, signal: AbortSignal): Promise<string>
}
