import React, { useEffect } from 'react'
import { BackHandler, Modal, StyleSheet, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { Action } from '../components/Action'
import { confirm, Link, Notice, ui } from '../components/ui'
import type { AppLock } from '../hooks/useAppLock'
import type { Account } from '../hooks/useSession'
import { colors as c, space } from '../theme/tokens'

/** A modal, so it also covers any menu that was open when the app was left. */
export function Lock({ lock, account }: { lock: AppLock; account: Account }) {
  const { unlock } = lock
  useEffect(() => { void unlock() }, [unlock])
  return <Modal visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => BackHandler.exitApp()}>
    <View style={s.page}>
      <View style={s.icon}><Feather name="lock" size={30} color={c.accent} /></View>
      <Text accessibilityRole="header" style={ui.heading}>Companion is locked</Text>
      <Text style={[ui.body, s.center]}>Use your fingerprint, face or phone PIN to continue.</Text>
      <Notice text={lock.error || account.error} />
      <View style={s.wide}><Action label="Unlock" loading={lock.busy} disabled={account.busy} onPress={() => void unlock()} /></View>
      <Link label="Sign out instead" disabled={lock.busy || account.busy}
        onPress={() => confirm('Sign out?', 'You’ll need your email and password to sign in again.', () => void account.signOut(), 'Sign out')} />
    </View>
  </Modal>
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.background, alignItems: 'center', justifyContent: 'center', padding: space.lg, gap: 16 },
  icon: { width: 72, height: 72, borderRadius: 24, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  wide: { alignSelf: 'stretch', marginTop: 8 },
})
