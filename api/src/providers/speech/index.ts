import type { Env } from '../../config/env.ts'
import { mockSpeechProvider } from './mock.ts'
import type { SpeechProvider } from './port.ts'

/** Only the mock exists. A paid provider gets its own adapter and env value, never a fallback. */
export function selectSpeechProvider(name: Env['SPEECH_PROVIDER']): SpeechProvider {
  switch (name) {
    case 'mock': return mockSpeechProvider
  }
}
