import type { Env } from '../../config/env.ts'
import { mockAiProvider, mockDownAiProvider } from './mock.ts'
import type { AiProvider } from './port.ts'

/** Only mocks exist. A paid provider gets its own adapter and env value, never a fallback. */
export function selectAiProvider(name: Env['AI_PROVIDER']): AiProvider {
  switch (name) {
    case 'mock': return mockAiProvider
    case 'mock-down': return mockDownAiProvider
  }
}
