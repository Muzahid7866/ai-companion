import type { Env } from '../../config/env.ts'
import { mockDownSpeechProvider, mockSpeechProvider } from './mock.ts'
import type { SpeechProvider } from './port.ts'
import { createSarvamProvider } from './sarvam.ts'

type SpeechEnv = Pick<Env, 'SPEECH_PROVIDER' | 'SARVAM_API_KEY' | 'SARVAM_SPEAKER'>

/** Runs exactly the provider named in the environment. Nothing falls back to a paid one. */
export function selectSpeechProvider(env: SpeechEnv): SpeechProvider {
  switch (env.SPEECH_PROVIDER) {
    case 'mock': return mockSpeechProvider
    case 'mock-down': return mockDownSpeechProvider
    case 'sarvam':
      if (!env.SARVAM_API_KEY) throw new Error('SARVAM_API_KEY is required')
      return createSarvamProvider({ apiKey: env.SARVAM_API_KEY, speaker: env.SARVAM_SPEAKER })
  }
}
