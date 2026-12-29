import type { Env } from '../../config/env.ts'
import { mockDownSpeechProvider, mockSpeechProvider } from './mock.ts'
import type { SpeechProvider } from './port.ts'

/** Only mocks exist. A paid provider gets its own adapter and env value, never a fallback. */
export function selectSpeechProvider(name: Env['SPEECH_PROVIDER']): SpeechProvider {
  switch (name) {
    case 'mock': return mockSpeechProvider
    case 'mock-down': return mockDownSpeechProvider
  }
}
