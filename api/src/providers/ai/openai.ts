import { z } from 'zod'
import { requireOk } from '../http.ts'
import type { AiProvider } from './port.ts'
import { personaPrompt } from './prompts.ts'

type Options = { apiKey: string; model: string; fetch?: typeof fetch }

// Text is not always in the first output item, so every message part is read.
const answerSchema = z.object({
  output: z.array(z.object({
    type: z.string(),
    content: z.array(z.object({ type: z.string(), text: z.string().optional(), refusal: z.string().optional() })).nullish(),
  })),
})

const eventSchema = z.object({ type: z.string(), delta: z.unknown().optional() })

/** Reads the server-sent events of a streamed answer. An answer that stops without a final event is a failure. */
async function readStream(response: Response, onText: (piece: string) => void): Promise<string> {
  if (!response.body) throw new Error('OpenAI sent no stream')
  const decoder = new TextDecoder()
  let waiting = ''
  let answer = ''
  for await (const bytes of response.body) {
    waiting += decoder.decode(bytes, { stream: true })
    const lines = waiting.split('\n')
    waiting = lines.pop()!
    for (const line of lines) {
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (!data || data === '[DONE]') continue
      const { type, delta } = eventSchema.parse(JSON.parse(data))
      if ((type === 'response.output_text.delta' || type === 'response.refusal.delta') && typeof delta === 'string') {
        answer += delta
        onText(delta)
      } else if (type === 'response.completed' || type === 'response.incomplete') return answer.trim()
      else if (type === 'response.failed' || type === 'error') throw new Error('OpenAI stream failed')
    }
  }
  throw new Error('OpenAI stream ended early')
}

/**
 * PAID: every reply is billed. Uses the OpenAI Responses API. Runs only when AI_PROVIDER=openai.
 * Errors carry the HTTP status but never the response body, which can repeat the user's words.
 */
export function createOpenAiProvider({ apiKey, model, fetch: send = fetch }: Options): AiProvider {
  return {
    name: 'openai',
    async reply({ persona, history, text, note, goal, settings }, signal, onText) {
      const content = [
        ...(note === undefined ? [] : [`Saved note I attached: "${note}"`]),
        ...(goal === undefined ? [] : [`Goal I attached:\n${goal}`]),
        text,
      ].join('\n\n')
      const input = [
        ...history.map(message => ({ role: message.role, content: message.text })),
        { role: 'user', content },
      ]
      const response = await requireOk('OpenAI', await send('https://api.openai.com/v1/responses', {
        method: 'POST',
        signal,
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model, instructions: personaPrompt(persona, settings), input,
          store: false, // stored by default otherwise
          reasoning: { effort: 'low' },
          max_output_tokens: 2000, // includes reasoning
          ...(onText ? { stream: true } : {}),
        }),
      }))
      if (onText) return readStream(response, onText)
      const { output } = answerSchema.parse(await response.json())
      return output.filter(item => item.type === 'message').flatMap(item => item.content ?? [])
        .map(part => part.text ?? part.refusal ?? '').join('').trim()
    },
  }
}
