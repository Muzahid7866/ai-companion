import type { AiProvider } from './port.ts'

/** Fixed replies marked [Demo]. Makes no network calls. */
export const mockAiProvider: AiProvider = {
  name: 'mock',
  async reply({ persona }) {
    return persona === 'coach' ? '[Demo] Aaj ka goal kya hai?' : '[Demo] Aaj ka din kaisa raha?'
  },
}
