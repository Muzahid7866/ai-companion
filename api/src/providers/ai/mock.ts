import { setTimeout as wait } from 'node:timers/promises'
import { REMEMBER } from '../../lib/reply.ts'
import type { AiProvider } from './port.ts'

/** Fails every call, to show an outage in a demo. Makes no network calls. */
export const mockDownAiProvider: AiProvider = {
  name: 'mock-down',
  async reply() {
    throw new Error('Simulated outage')
  },
}

/**
 * Fixed replies marked [Demo]. Makes no network calls. A message that starts with "yaad rakhna" or
 * "remember" gets a note suggestion with the rest of its words, to show that feature in a demo.
 */
export const mockAiProvider: AiProvider = {
  name: 'mock',
  async reply({ persona, text }, signal, onText) {
    const fact = /^(?:yaad rakhna|remember)(?: ki| that)?[\s:,]+(.+)/i.exec(text)?.[1]
    const answer = (persona === 'coach' ? '[Demo] Aaj ka goal kya hai?' : '[Demo] Aaj ka din kaisa raha?')
      + (fact ? `\n${REMEMBER} ${fact}` : '')
    if (onText) {
      for (const piece of answer.split(/(?<= )/)) {
        await wait(60, undefined, { signal })
        onText(piece)
      }
    }
    return answer
  },
}
