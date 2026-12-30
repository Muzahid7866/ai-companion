import React, { useState } from 'react'
import Feather from '@expo/vector-icons/Feather'
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native'
import type { PreviewSetting } from '../hooks/usePreviews'
import { Action } from '../components/Action'
import type { Account } from '../hooks/useSession'
import { passwordError } from '../services/validation'
import { colors, space } from '../theme/tokens'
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

export function Profile({ account, previews }: { account: Account; previews: PreviewSetting }) {
  const [deleting, setDeleting] = useState(false)
  const [directory, setDirectory] = useState(false)
  const [screen, setScreen] = useState<'replies' | 'security'>()
  function toggle() { account.resetError(); setDeleting(!deleting) }
  useBack(deleting, () => { if (!account.busy) toggle() })
  if (directory) return <Admin api={account.api!} demo={account.fixture} close={() => setDirectory(false)} />
  const back = () => setScreen(undefined)
  if (screen === 'replies') return <ReplySettings api={account.api!} back={back} />
  if (screen === 'security') return <Security api={account.api!} back={back} />
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.page, { justifyContent: 'flex-start', padding: 20 }]}>
    {deleting ? <DeleteForm account={account} back={toggle} /> : <>
      <Text accessibilityRole="header" style={s.heading}>Profile</Text>
      <CustomerProfile account={account} openAdmin={() => setDirectory(true)} />
      <View style={[s.card, { paddingVertical: 6 }]}>
        {([['replies', 'message-square', 'Replies and usage'], ['security', 'lock', 'Password and devices']] as const).map(([id, icon, label]) =>
          <Pressable key={id} accessibilityRole="button" disabled={account.busy} style={[s.identity, { minHeight: 52 }]}
            onPress={() => { account.resetError(); setScreen(id) }}>
            <Feather name={icon} size={20} color={colors.accent} />
            <Text style={[s.label, { flex: 1 }]}>{label}</Text>
            <Feather name="chevron-right" size={18} color={colors.muted} />
          </Pressable>)}
      </View>
      <View style={s.card}>
        <View style={s.identity}>
          <View style={s.device}><Feather name="smartphone" size={22} color={colors.accent} /></View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.label}>Signed in on this device</Text>
            <Text style={s.hint}>Until {new Date(account.expiresAt!).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</Text>
          </View>
        </View>
        <ErrorText text={account.error} />
        <Action label="Sign out" loading={account.busy} onPress={account.signOut} />
      </View>
      <View style={s.card}>
        <View style={s.identity}>
          <Feather name={previews.enabled ? 'eye' : 'eye-off'} size={20} color={colors.accent} />
          <Text style={[s.label, { flex: 1 }]}>Home previews</Text>
          <Switch accessibilityLabel="Home previews" value={previews.enabled}
            disabled={previews.busy || account.busy} onValueChange={previews.change}
            trackColor={{ true: colors.accent, false: colors.border }} />
        </View>
        <Text style={s.hint}>Show message, draft, note and goal text on Home for all accounts on this device.</Text>
        {!!previews.error && <Text accessibilityRole="alert" style={s.error}>{previews.error}</Text>}
      </View>
      <View style={s.card}>
        <View style={s.identity}>
          <Feather name="shield" size={20} color={colors.accent} />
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
  identity: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  heading: { fontSize: 31, lineHeight: 38, letterSpacing: -1.3, fontWeight: '700', color: colors.ink },
  body: { fontSize: 16, lineHeight: 24, color: colors.muted, marginBottom: 8 },
  device: { backgroundColor: colors.accentSoft, width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  card: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: space.md, borderRadius: 20, gap: 12 },
  group: { gap: 7 },
  label: { fontSize: 15, fontWeight: '600', color: colors.ink },
  field: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  focus: { borderColor: colors.accent },
  invalid: { borderColor: colors.danger },
  input: { flex: 1, minHeight: 54, paddingHorizontal: 14, fontSize: 16, color: colors.ink },
  toggle: { minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 14 },
  link: { color: colors.accent, fontWeight: '600', fontSize: 15 },
  hint: { color: colors.muted, fontSize: 14 },
  error: { color: colors.danger, lineHeight: 21 },
})
