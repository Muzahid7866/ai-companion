import React, { useEffect, useState } from 'react'
import { ActivityIndicator, Alert, ScrollView, View } from 'react-native'
import { Text, TextInput } from '../components/Text'
import { Directory } from 'expo-file-system'
import { Action } from '../components/Action'
import { SettingLabel, Chips, confirm, explain, Header, Link, Notice, ui, useTask } from '../components/ui'
import { useBack } from '../hooks/useBack'
import type { createApi } from '../services/api'
import { localDay } from '../services/moods'
import { confirmError, passwordError } from '../services/validation'
import type { Settings, SignIn, Usage } from '../types/contract'
import { colors as c } from '../theme/tokens'

type Api = ReturnType<typeof createApi>
type Screen = { api: Api; back: () => void }

const lengthOptions = [{ value: 'short', label: 'Short' }, { value: 'medium', label: 'Medium' }, { value: 'long', label: 'Long' }] as const
const languageOptions = [{ value: 'auto', label: 'Same as mine' }, { value: 'English', label: 'English' },
  { value: 'Hindi', label: 'हिन्दी' }, { value: 'Hinglish', label: 'Hinglish' }] as const
const toneOptions = [{ value: 'gentle', label: 'Gentle' }, { value: 'balanced', label: 'Balanced' }, { value: 'direct', label: 'Direct' }] as const

export function ReplySettings({ api, back }: Screen) {
  const [value, setValue] = useState<Settings>()
  const [usage, setUsage] = useState<Usage>()
  const { busy, error, run } = useTask()
  useBack(true, back)
  const load = () => run(async () => {
    const [settings, used] = await Promise.all([api.settings(), api.usage()])
    setValue(settings)
    setUsage(used)
  })
  useEffect(() => { void load() }, [api])
  // Each tap saves. On failure the old choice stays selected.
  const save = (change: Partial<Settings>) => run(async () => setValue(await api.saveSettings({ ...value!, ...change })))
  return <ScrollView contentContainerStyle={ui.page}>
    <Header title="Replies and usage" back={back} />
    <Notice text={error} />
    {!value && (busy ? <ActivityIndicator color={c.accent} /> : <Link label="Reload" onPress={load} />)}
    {value && <View style={ui.card}>
      <SettingLabel name="kits" label="Reply length" />
      <Chips label="Reply length" options={lengthOptions} value={value.replyLength} disabled={busy} onChange={replyLength => save({ replyLength })} />
      <SettingLabel name="globe" label="Reply language" />
      <Chips label="Reply language" options={languageOptions} value={value.replyLanguage} disabled={busy} onChange={replyLanguage => save({ replyLanguage })} />
      <SettingLabel name="chat" label="Tone" />
      <Chips label="Tone" options={toneOptions} value={value.replyTone} disabled={busy} onChange={replyTone => save({ replyTone })} />
      <Text style={ui.caption}>Applies to your next message, in both chats. Voice replies are never longer than medium.</Text>
    </View>}
    {usage && <View style={ui.card}>
      <SettingLabel name="chart" label="Used today" />
      {([['AI replies', usage.chatCalls], ['Voice seconds', usage.voiceSeconds]] as const).map(([label, { used, limit }]) =>
        <View key={label} style={{ gap: 8 }}>
          <View style={ui.between}><Text style={ui.caption}>{label}</Text><Text style={ui.caption}>{used} of {limit}</Text></View>
          <View style={ui.track}><View style={{ height: 8, borderRadius: 4, backgroundColor: c.accent, width: `${limit ? Math.min(100, used / limit * 100) : 100}%` }} /></View>
        </View>)}
      <Text style={ui.caption}>Resets at {new Date(usage.resetsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
    </View>}
  </ScrollView>
}

function PasswordForm({ api, changed }: { api: Api; changed: () => void }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [visible, setVisible] = useState(false)
  const { busy, error, run, setError } = useTask('Too many wrong passwords. Please wait before trying again.')
  function submit() {
    const issue = passwordError(current) ? 'Enter your current password.' : passwordError(next) ? 'New password: ' + passwordError(next)
      : next === current ? 'Choose a password you aren’t using now.' : confirmError(next, again)
    if (issue) return setError(issue)
    void run(async () => {
      await api.changePassword(current, next)
      setCurrent(''); setNext(''); setAgain('')
      Alert.alert('Password changed', 'Other devices have been signed out.')
      changed()
    })
  }
  const field = (label: string, value: string, set: (text: string) => void, kind: 'current-password' | 'new-password') =>
    <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={c.muted} style={ui.input} editable={!busy} value={value}
      onChangeText={set} secureTextEntry={!visible} autoCapitalize="none" autoCorrect={false} autoComplete={kind} />
  return <View style={ui.card}>
    <View style={ui.between}>
      <SettingLabel name="lock" label="Change password" />
      <Link label={visible ? 'Hide' : 'Show'} onPress={() => setVisible(!visible)} />
    </View>
    {field('Current password', current, setCurrent, 'current-password')}
    {field('New password', next, setNext, 'new-password')}
    {field('Repeat new password', again, setAgain, 'new-password')}
    <Text style={ui.caption}>12–128 characters. Other devices will be signed out.</Text>
    <Notice text={error} />
    <Action label="Change password" loading={busy} onPress={submit} />
  </View>
}

export function Security({ api, back }: Screen) {
  const [items, setItems] = useState<SignIn[]>()
  const { busy, error, run } = useTask()
  useBack(true, back)
  const refresh = async () => setItems((await api.signIns()).items)
  const load = () => run(refresh)
  useEffect(() => { void load() }, [api])
  const when = (date: string) => new Date(date).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ui.page}>
    <Header title="Password and devices" back={back} />
    <PasswordForm api={api} changed={load} />
    <View style={ui.card}>
      <SettingLabel name="phone" label="Signed-in devices" />
      <Text style={ui.caption}>Device names aren’t stored, so sign-ins are listed by time.</Text>
      <Notice text={error} />
      {!items && (busy ? <ActivityIndicator color={c.accent} /> : <Link label="Reload" onPress={load} />)}
      {items?.map(item => <View key={item.id} style={[ui.between, { minHeight: 56, borderTopWidth: 1, borderColor: c.border, paddingTop: 8 }]}>
        <Text style={ui.text}>{item.current ? 'This device' : 'Other device'}{'\n'}<Text style={ui.caption}>Since {when(item.createdAt)}</Text></Text>
        {!item.current && <Link danger label="Sign out" disabled={busy} onPress={() => run(async () => { await api.endSignIn(item.id); await refresh() })} />}
      </View>)}
      {items && items.length > 1 && <Action secondary label="Sign out all other devices" disabled={busy} onPress={() =>
        confirm('Sign out other devices?', 'This device stays signed in.', () => run(async () => { await api.endOtherSignIns(); await refresh() }), 'Sign out')} />}
    </View>
  </ScrollView>
}

/** Saves a JSON copy in a folder the user picks. Nothing is kept by the app. */
export function ExportData({ api }: { api: Api }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function save() {
    setBusy(true)
    setMessage('')
    try {
      let folder: Directory
      try { folder = await Directory.pickDirectoryAsync() }
      catch { return setMessage('No folder chosen. Nothing was saved.') }
      let text: string
      try { text = JSON.stringify(await api.exportData(), null, 2) }
      catch (e) { return setMessage(explain(e)) }
      const name = 'companion-data-' + localDay() + '.json'
      folder.createFile(name, 'application/json').write(text)
      setMessage('Saved ' + name + '.')
    } catch { setMessage('Couldn’t save the file. Try another folder.') }
    finally { setBusy(false) }
  }
  return <>
    <Action secondary label="Save a copy of my data" loading={busy} onPress={() => Alert.alert('Save your data?',
      'The file contains your private chats, notes, moods and goals, and it isn’t locked. Choose a folder only you can open.', [
        { text: 'Cancel', style: 'cancel' }, { text: 'Choose folder', onPress: () => void save() }])} />
    {!!message && <Text accessibilityLiveRegion="polite" style={ui.caption}>{message}</Text>}
  </>
}
