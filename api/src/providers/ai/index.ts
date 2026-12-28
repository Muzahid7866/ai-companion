import type { Env } from '../../config/env.ts'
import { mockAiProvider } from './mock.ts'
import type { AiProvider } from './port.ts'

/** Only the mock exists. A paid provider gets its own adapter and env value, never a fallback. */
export function selectAiProvider(name: Env['AI_PROVIDER']): AiProvider {
  switch (name) {
    case 'mock': return mockAiProvider
  }
}
