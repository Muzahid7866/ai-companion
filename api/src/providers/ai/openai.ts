import { z } from 'zod'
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

/**
 * PAID: every reply is billed. Uses the OpenAI Responses API. Runs only when AI_PROVIDER=openai.
 * Errors carry the HTTP status but never the response body, which can repeat the user's words.
 */
export function createOpenAiProvider({ apiKey, model, fetch: send = fetch }: Options): AiProvider {
  return {
    name: 'openai',
    async reply({ persona, history, text, note }, signal) {
      const input = [
        ...history.map(message => ({ role: message.role, content: message.text })),
        { role: 'user', content: note === undefined ? text : `Saved note I attached: "${note}"\n\n${text}` },
      ]
      const response = await send('https://api.openai.com/v1/responses', {
        method: 'POST',
        signal,
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model, instructions: personaPrompt(persona), input,
          store: false, // stored by default otherwise
          reasoning: { effort: 'low' },
          max_output_tokens: 2000, // includes reasoning
        }),
      })
      if (!response.ok) {
        await response.body?.cancel()
        throw Object.assign(new Error('OpenAI request failed'), { code: `HTTP_${response.status}` })
      }
      const { output } = answerSchema.parse(await response.json())
      return output.filter(item => item.type === 'message').flatMap(item => item.content ?? [])
        .map(part => part.text ?? part.refusal ?? '').join('').trim()
    },
  }
}
