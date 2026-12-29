import type { Env } from '../../config/env.ts'
import { mockAiProvider, mockDownAiProvider } from './mock.ts'
import { createOpenAiProvider } from './openai.ts'
import type { AiProvider } from './port.ts'

type AiEnv = Pick<Env, 'AI_PROVIDER' | 'OPENAI_API_KEY' | 'OPENAI_MODEL'>

/** Runs exactly the provider named in the environment. Nothing falls back to a paid one. */
export function selectAiProvider(env: AiEnv): AiProvider {
  switch (env.AI_PROVIDER) {
    case 'mock': return mockAiProvider
    case 'mock-down': return mockDownAiProvider
    case 'openai':
      if (!env.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY is required')
      return createOpenAiProvider({ apiKey: env.OPENAI_API_KEY, model: env.OPENAI_MODEL })
  }
}
