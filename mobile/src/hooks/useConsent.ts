import { useCallback, useRef } from 'react'
import { Alert } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { createConsent, type ConsentKind } from '../services/consent'

// v2 added goals to the notice, so everyone who accepted v1 is asked again.
const key = 'companion.aiNotice.v2'
export const consent = createConsent({
  read: () => SecureStore.getItemAsync(key),
  save: value => SecureStore.setItemAsync(key, value),
})

const notices = {
  chat: ['Your message goes to an AI service',
    'To write a reply, we send your message, recent messages from this chat and any note or goal you attach to an outside AI service. Don’t share passwords or bank details.'],
  voice: ['Your recording goes to AI services',
    'To reply, we send your recording, recent messages from this chat and any note or goal you attach to outside speech and AI services. We don’t keep the recording. Don’t share passwords or bank details.'],
} as const

export type Agree = (kind: ConsentKind) => Promise<boolean>

/** Resolves true once the user has accepted the notice for this account. Nothing may be sent on false. */
export function useConsent(email: string | undefined, demo: boolean): Agree {
  const asking = useRef(false)
  // A session saved by an older build has no email. It is asked once per sign-in.
  const unnamed = useRef(new Set<ConsentKind>())
  return useCallback(async kind => {
    // The local demo sends nothing to outside services.
    if (demo) return true
    if (asking.current) return false
    asking.current = true
    try {
      if (email ? await consent.has(email, kind) : unnamed.current.has(kind)) return true
      const [title, body] = notices[kind]
      const accepted = await new Promise<boolean>(resolve => Alert.alert(title, body, [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Continue', onPress: () => resolve(true) },
      ], { cancelable: true, onDismiss: () => resolve(false) }))
      if (!accepted) return false
      if (email) await consent.accept(email, kind)
      else unnamed.current.add(kind)
      return true
    } finally { asking.current = false }
  }, [email, demo])
}
