import type { AiProvider } from './port.ts'

/** Fails every call, to show an outage in a demo. Makes no network calls. */
export const mockDownAiProvider: AiProvider = {
  name: 'mock-down',
  async reply() {
    throw new Error('Simulated outage')
  },
}

/** Fixed replies marked [Demo]. Makes no network calls. */
export const mockAiProvider: AiProvider = {
  name: 'mock',
  async reply({ persona }) {
    return persona === 'coach' ? '[Demo] Aaj ka goal kya hai?' : '[Demo] Aaj ka din kaisa raha?'
  },
}
