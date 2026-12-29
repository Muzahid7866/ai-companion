import React, { useState } from 'react'
import Feather from '@expo/vector-icons/Feather'
import { Image, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { Action } from '../components/Action'
import type { Account } from '../hooks/useSession'
import type { Mode } from '../services/session'
import { emailError, passwordError } from '../services/validation'
import { colors, space } from '../theme/tokens'
import { useBack } from '../hooks/useBack'

function ErrorText({ text }: { text: string }) {
  return text ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.error}>{text}</Text> : null
}

function Password({ value, change, busy, registering, error, submit }: {
  value: string
  change: (text: string) => void
  busy: boolean
  registering: boolean
  error: string
  submit: () => void
}) {
  const [visible, setVisible] = useState(false)
  const [focused, setFocused] = useState(false)
  return <View style={s.group}>
    <Text style={s.label}>Password</Text>
    <View style={[s.field, focused && s.focus, !!error && s.invalid]}>
      <TextInput accessibilityLabel="Password" style={s.input} editable={!busy}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        autoComplete={registering ? 'new-password' : 'current-password'}
        autoCorrect={false} autoCapitalize="none" secureTextEntry={!visible}
        value={value} onChangeText={change} onSubmitEditing={submit} returnKeyType="done" />
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => setVisible(!visible)}
        accessibilityLabel={visible ? 'Hide password' : 'Show password'} style={s.toggle}>
        <Text style={s.link}>{visible ? 'Hide' : 'Show'}</Text>
      </Pressable>
    </View>
    {error ? <ErrorText text={error} /> : <Text style={s.hint}>12–128 characters</Text>}
  </View>
}

function Form({ account, mode, back }: {
  account: Account
  mode: Mode | 'delete'
  back: () => void
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [focused, setFocused] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const deleting = mode === 'delete'
  const registering = mode === 'register'
  const emailIssue = deleting ? '' : emailError(email)
  const passwordIssue = passwordError(password)
  const { busy, error, resetError } = account
  function submit() {
    if (busy) return
    setAttempted(true)
    if (emailIssue || passwordIssue) return
    if (mode === 'delete') {
      Alert.alert('Delete your account?', 'Your account and its data will be permanently removed. This can’t be undone.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete permanently', style: 'destructive', onPress: () => account.removeAccount(password) },
      ])
    } else void account.authenticate(mode, email, password)
  }
  return <>
    <Text style={s.heading} accessibilityRole="header">
      {deleting ? 'Delete account' : registering ? 'Create your account' : 'Welcome back'}
    </Text>
    <Text style={s.body}>{deleting ? 'Enter your current password to continue. You’ll confirm before anything is deleted.'
      : registering ? 'Choose an email and password to get started.' : 'Sign in with your email and password.'}</Text>
    {!deleting && <View style={s.group}>
      <Text style={s.label}>Email</Text>
      <View style={[s.field, focused && s.focus, attempted && !!emailIssue && s.invalid]}>
        <TextInput style={s.input} accessibilityLabel="Email" placeholder="name@example.com"
          placeholderTextColor={colors.muted} autoComplete="email" keyboardType="email-address"
          autoCapitalize="none" autoCorrect={false} editable={!busy} value={email}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          onChangeText={text => { resetError(); setEmail(text) }} />
      </View>
      {attempted && <ErrorText text={emailIssue} />}
    </View>}
    <Password value={password} busy={busy} registering={registering} submit={submit}
      change={text => { resetError(); setPassword(text) }} error={attempted ? passwordIssue : ''} />
    <ErrorText text={error} />
    <Action danger={deleting} loading={busy} onPress={submit}
      label={deleting ? 'Review deletion' : registering ? 'Create account' : 'Sign in'} />
    <Action secondary disabled={busy} label={deleting ? 'Cancel' : 'Back'} onPress={back} />
  </>
}

export function Welcome({ account }: { account: Account }) {
  const [mode, setMode] = useState<Mode | null>(null)
  function show(next: Mode | null) { account.resetError(); setMode(next) }
  useBack(!!mode, () => { if (!account.busy) show(null) })
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.page}>
    {mode ? <Form account={account} mode={mode} back={() => show(null)} /> : <>
      <Image source={require('../../assets/companion.png')} style={s.hero} />
      <Text accessibilityRole="header" style={s.heading}>Welcome to{ '\n' }Companion</Text>
      <Text style={s.body}>Talk through your day, plan a career move or save a thought for later.</Text>
      <ErrorText text={account.error} />
      <Action label="Create account" onPress={() => show('register')} />
      <Action secondary label="Sign in" onPress={() => show('login')} />
    </>}
  </ScrollView>
}

export function Profile({ account }: { account: Account }) {
  const [deleting, setDeleting] = useState(false)
  function toggle() { account.resetError(); setDeleting(!deleting) }
  useBack(deleting, () => { if (!account.busy) toggle() })
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.page, { justifyContent: 'flex-start', padding: 20 }]}>
    {deleting ? <Form mode="delete" account={account} back={toggle} /> : <>
      <Text accessibilityRole="header" style={s.heading}>Profile</Text>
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
          <Feather name="shield" size={20} color={colors.accent} />
          <Text style={s.label}>Your data</Text>
        </View>
        <Text style={s.body}>{account.fixture
          ? 'This demo uses sample replies. Restarting the local server clears accounts, chats and notes.'
          : 'Clear conversations in Chat. Delete saved notes separately in Memory.'}</Text>
      </View>
      <Pressable accessibilityRole="button" disabled={account.busy} onPress={toggle} style={s.toggle}>
        <Text style={[s.link, s.error]}>Delete account</Text>
      </Pressable>
    </>}
  </ScrollView>
}

const s = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'center', padding: space.lg, gap: 16 },
  hero: { width: 96, height: 96, borderRadius: 28, marginBottom: 10 },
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
