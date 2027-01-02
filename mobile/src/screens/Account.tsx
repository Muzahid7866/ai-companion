import { SectionCover } from '../components/SectionCover'
import React, { useState } from 'react'
import Feather from '@expo/vector-icons/Feather'
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native'
import { Text, TextInput } from '../components/Text'
import type { PreviewSetting } from '../hooks/usePreviews'
import type { AppLock } from '../hooks/useAppLock'
import { useReminder } from '../hooks/useReminder'
import { reminderTimes } from '../services/reminder'
import { Chips, Link, RowIcon, ui } from '../components/ui'
import { Action } from '../components/Action'
import type { Account } from '../hooks/useSession'
import { passwordError } from '../services/validation'
import { colors, space, type } from '../theme/tokens'
import { useBack } from '../hooks/useBack'
import { CustomerProfile } from './CustomerProfile'
import { Admin } from './Admin'
import { ExportData, ReplySettings, Security } from './Settings'

function ErrorText({ text }: { text: string }) {
  return text ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.error}>{text}</Text> : null
}

function DeleteForm({ account, back }: { account: Account; back: () => void }) {
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [focused, setFocused] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const issue = attempted ? passwordError(password) : ''
  const { busy, error, resetError } = account
  function submit() {
    if (busy) return
    setAttempted(true)
    if (passwordError(password)) return
    Alert.alert('Delete your account?', 'Your account and its data will be permanently removed. This can’t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete permanently', style: 'destructive', onPress: () => account.removeAccount(password) },
    ])
  }
  return <>
    <Text style={s.heading} accessibilityRole="header">Delete account</Text>
    <Text style={s.body}>Enter your current password to continue. You’ll confirm before anything is deleted.</Text>
    <View style={s.group}>
      <Text style={s.label}>Password</Text>
      <View style={[s.field, focused && s.focus, !!issue && s.invalid]}>
        <TextInput accessibilityLabel="Password" style={s.input} editable={!busy}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          autoComplete="current-password" autoCorrect={false} autoCapitalize="none" secureTextEntry={!visible}
          value={password} onChangeText={text => { resetError(); setPassword(text) }}
          onSubmitEditing={submit} returnKeyType="done" />
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => setVisible(!visible)}
          accessibilityLabel={visible ? 'Hide password' : 'Show password'} style={s.toggle}>
          <Text style={s.link}>{visible ? 'Hide' : 'Show'}</Text>
        </Pressable>
      </View>
      {issue ? <ErrorText text={issue} /> : <Text style={s.hint}>12–128 characters</Text>}
    </View>
    <ErrorText text={error} />
    <Action danger loading={busy} onPress={submit} label="Review deletion" />
    <Action secondary disabled={busy} label="Cancel" onPress={back} />
  </>
}

function Reminder({ disabled }: { disabled: boolean }) {
  const reminder = useReminder()
  return <View style={s.card}>
    <View style={s.identity}>
      <RowIcon name="bell" />
      <Text style={[s.label, { flex: 1 }]}>Daily reminder</Text>
      <Switch accessibilityLabel="Daily reminder" value={reminder.time !== null}
        disabled={reminder.busy || disabled} onValueChange={reminder.toggle}
        thumbColor={colors.white} trackColor={{ true: colors.accent, false: colors.faint }} />
    </View>
    {reminder.time !== null && <Chips label="Reminder time" options={reminderTimes} value={reminder.time}
      disabled={reminder.busy} onChange={reminder.change} />}
    <Text style={s.hint}>A nudge to log your mood. Your phone may show it up to an hour late. Signing out turns it off.</Text>
    {reminder.blocked && <>
      <ErrorText text="Notifications are off for Companion." />
      <Link label="Open phone settings" onPress={() => void Linking.openSettings()} />
    </>}
    <ErrorText text={reminder.error} />
  </View>
}

export function Profile({ account, previews, lock }: { account: Account; previews: PreviewSetting; lock: AppLock }) {
  const [deleting, setDeleting] = useState(false)
  const [directory, setDirectory] = useState(false)
  const [screen, setScreen] = useState<'replies' | 'security'>()
  function toggle() { account.resetError(); setDeleting(!deleting) }
  useBack(deleting, () => { if (!account.busy) toggle() })
  if (directory) return <Admin api={account.api!} demo={account.fixture} close={() => setDirectory(false)} />
  const back = () => setScreen(undefined)
  if (screen === 'replies') return <ReplySettings api={account.api!} back={back} />
  if (screen === 'security') return <Security api={account.api!} back={back} />
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.page, { justifyContent: 'flex-start', padding: 16 }]}>
    {deleting ? <DeleteForm account={account} back={toggle} /> : <>
      <SectionCover title="Profile" photo="profile" detail="Account, preferences and privacy" />
      <CustomerProfile account={account} openAdmin={() => setDirectory(true)} />
      <View style={[s.card, { paddingVertical: 4, gap: 0 }]}>
        {([['replies', 'chat', 'Replies and usage'], ['security', 'key', 'Password and devices']] as const).map(([id, icon, label]) =>
          <Pressable key={id} accessibilityRole="button" disabled={account.busy} style={({ pressed }) => [s.identity, { minHeight: 60,
            paddingVertical: 8, opacity: pressed ? .55 : 1 }, id === 'security' && s.divider]}
            onPress={() => { account.resetError(); setScreen(id) }}>
            <RowIcon name={icon} />
            <Text style={[s.label, { flex: 1 }]}>{label}</Text>
            <Feather name="chevron-right" size={18} color={colors.muted} />
          </Pressable>)}
      </View>
      <View style={s.card}>
        <View style={s.identity}>
          <RowIcon name="phone" />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.label}>Signed in on this device</Text>
            <Text style={s.hint}>Until {new Date(account.expiresAt!).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</Text>
          </View>
        </View>
        <ErrorText text={account.error} />
        <Action secondary label="Sign out" loading={account.busy} onPress={account.signOut} />
      </View>
      <View style={s.card}>
        <View style={s.identity}>
          <RowIcon name="lock" />
          <Text style={[s.label, { flex: 1 }]}>App lock</Text>
          <Switch accessibilityLabel="App lock" value={lock.enabled}
            disabled={lock.busy || account.busy} onValueChange={next => void lock.change(next)}
            thumbColor={colors.white} trackColor={{ true: colors.accent, false: colors.faint }} />
        </View>
        <Text style={s.hint}>Ask for your fingerprint, face or phone PIN when you open the app or return after 30 seconds.</Text>
        <ErrorText text={lock.error} />
      </View>
      <Reminder disabled={account.busy} />
      <View style={s.card}>
        <View style={s.identity}>
          <RowIcon name="eye" />
          <Text style={[s.label, { flex: 1 }]}>Home previews</Text>
          <Switch accessibilityLabel="Home previews" value={previews.enabled}
            disabled={previews.busy || account.busy} onValueChange={previews.change}
            thumbColor={colors.white} trackColor={{ true: colors.accent, false: colors.faint }} />
        </View>
        <Text style={s.hint}>Show message, draft, note and goal text on Home for all accounts on this device.</Text>
        {!!previews.error && <Text accessibilityRole="alert" style={s.error}>{previews.error}</Text>}
      </View>
      <View style={s.card}>
        <View style={s.identity}>
          <RowIcon name="shield" />
          <Text style={s.label}>Your data</Text>
        </View>
        <Text style={s.body}>{account.fixture
          ? 'This demo uses sample replies. Restarting the local server clears everything.'
          : 'Clear conversations in Chat. Delete notes in Memory, goals in Goals and check-ins in Mood.'}</Text>
        <ExportData api={account.api!} />
      </View>
      <Pressable accessibilityRole="button" disabled={account.busy} onPress={toggle} style={s.toggle}>
        <Text style={[s.link, s.error]}>Delete account</Text>
      </Pressable>
    </>}
  </ScrollView>
}

const s = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'center', padding: space.lg, gap: 16 },
  identity: { ...ui.row, gap: 12 },
  heading: ui.title,
  body: { fontSize: type.body, lineHeight: 24, color: colors.muted, marginBottom: 8 },
  divider: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  card: ui.card,
  group: { gap: 8 },
  label: ui.label,
  field: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  focus: { borderColor: colors.accent },
  invalid: { borderColor: colors.danger },
  input: { flex: 1, minHeight: 54, paddingHorizontal: 16, fontSize: type.body, color: colors.ink },
  toggle: { minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16 },
  link: { color: colors.accent, fontWeight: '600', fontSize: type.body },
  hint: { color: colors.muted, fontSize: type.caption },
  error: { color: colors.danger, lineHeight: 21 },
})
