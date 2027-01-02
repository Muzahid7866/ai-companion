import { Icon3D } from '../components/Motion'
import React, { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { Text, TextInput } from '../components/Text'
import { SafeAreaView } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import { Action } from '../components/Action'
import { useKeyboard } from '../hooks/useKeyboard'
import type { Account } from '../hooks/useSession'
import { colors as c, type } from '../theme/tokens'
import { ApiError, type createApi } from '../services/api'
import { blankDetails, cleanDetails, detailsError, initials, languages, type Customer, type Details, type Entry, type ProfileData } from '../services/profile'
import { emailError } from '../services/validation'

type Api = ReturnType<typeof createApi>
export function Identity({ person }: { person: Pick<Customer, 'email' | 'name'> }) {
  return <View style={s.row}>
    <View style={s.avatar}><Text style={s.initials}>{initials(person.name, person.email)}</Text></View>
    <View style={{ flex: 1, gap: 4 }}>
      <Text style={s.name} numberOfLines={2}>{person.name || 'Name not set'}</Text>
      <Text selectable style={s.hint}>{person.email}</Text>
    </View>
  </View>
}

export function DetailsView({ person }: { person: Customer & { source?: Entry['source'] } }) {
  return <View style={s.fields}>
    {[
      ['Phone', person.phone || 'Not added'], ['City', person.city || 'Not added'],
      ['Language', person.language],
      [person.source === 'manual' ? 'Added' : 'Joined', new Date(person.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })],
    ].map(([key, value]) => <View key={key} style={s.row}>
      <Text style={[s.hint, { width: 96 }]}>{key}</Text>
      <Text selectable style={[s.label, { flex: 1, textAlign: 'right' }]}>{value}</Text>
    </View>)}
  </View>
}

type EditorProps = { api: Api; close: () => void; fixture: boolean } & (
  { mode: 'self'; person: ProfileData; saved: (next: ProfileData) => void } |
  { mode: 'admin'; person?: Entry; saved: (next: Entry) => void }
)

export function Editor(props: EditorProps) {
  const { api, person, close, fixture } = props
  const adding = !person
  const original = person ? cleanDetails(person) : blankDetails()
  const [draft, setDraft] = useState<Details>(original)
  const [email, setEmail] = useState(person?.email ?? '')
  const [attempted, setAttempted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const keyboard = useKeyboard()
  const manual = props.mode === 'admin' && (!props.person || props.person.source === 'manual')
  const issue = (adding && emailError(email)) || (manual && !draft.name.trim() && 'Enter a full name.') || detailsError(draft)
  const changed = JSON.stringify(cleanDetails(draft)) !== JSON.stringify(original) || email !== (person?.email ?? '')
  function cancel() {
    if (lock.current) return
    if (!changed) return close()
    Alert.alert('Discard changes?', 'Your saved details will stay the same.', [
      { text: 'Keep editing', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: close },
    ])
  }
  async function save() {
    setAttempted(true)
    if (lock.current || issue || !changed) return
    lock.current = true
    setBusy(true)
    try {
      if (props.mode === 'self') props.saved(await api.saveProfile(draft))
      else props.saved(props.person ? await api.editCustomer(props.person.id, draft) : await api.addCustomer(email, draft))
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setError('This email is already in use. Search the directory first.')
      else if (e instanceof ApiError && e.status === 403) setError('You no longer have permission to save these changes.')
      else if (e instanceof ApiError && e.status === 400) setError('Check your details and try again.')
      else setError('Save not confirmed. Close and refresh before retrying.')
    } finally { lock.current = false; setBusy(false) }
  }
  return <Modal visible animationType="slide" onRequestClose={cancel}>
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.page, { paddingBottom: 40 + keyboard }]}>
        <Text accessibilityRole="header" style={s.heading}>{adding ? 'Add customer' : props.mode === 'self' ? 'Edit profile' : 'Edit customer'}</Text>
        {person ? <Text style={s.hint}>{person.email}</Text> : <View style={{ gap: 8 }}>
          <Text style={s.label}>Email</Text>
          <TextInput accessibilityLabel="Customer email" value={email} editable={!busy} autoCapitalize="none"
            keyboardType="email-address" autoCorrect={false} maxLength={254} style={s.input}
            onChangeText={v => { setEmail(v); setError('') }} />
        </View>}
        <Text style={s.hint}>{fixture ? 'Local demo. Use fictional details only. ' : ''}{manual
          ? 'Name and email are required. A manual contact has no login. No invitation will be sent.'
          : props.mode === 'admin' ? 'These changes will appear in the customer’s profile.'
          : 'These fields are optional. Account administrators can see them.'}</Text>
        {(['name', 'phone', 'city'] as const).map(key => {
          const label = { name: 'Full name', phone: 'Phone number', city: 'City' }[key]
          return <View key={key} style={{ gap: 8 }}>
            <Text style={s.label}>{label}</Text>
            <TextInput accessibilityLabel={label} style={s.input} value={draft[key]} editable={!busy}
              autoCapitalize="words" keyboardType={key === 'phone' ? 'phone-pad' : 'default'}
              onChangeText={text => { setError(''); setDraft({ ...draft, [key]: text }) }} />
          </View>
        })}
        <Text style={s.label}>Preferred language</Text>
        <View style={s.row}>{languages.map(language =>
          <Pressable key={language} accessibilityRole="radio" accessibilityState={{ checked: draft.language === language }}
            disabled={busy} onPress={() => setDraft({ ...draft, language })}
            style={[s.choice, draft.language === language && { backgroundColor: c.accent }]}>
            <Text style={{ color: draft.language === language ? c.white : c.accent, fontWeight: '600' }}>{language}</Text>
          </Pressable>)}</View>
        <Text style={s.hint}>This records your preference. It doesn’t change the app language.</Text>
        {!!((attempted && issue) || error) && <Text accessibilityRole="alert" style={{ color: c.danger, fontSize: type.caption }}>{issue || error}</Text>}
        <Action label={adding ? 'Add customer' : 'Save changes'} onPress={save} loading={busy} disabled={!changed} />
        <Action label="Cancel" secondary disabled={busy} onPress={cancel} />
      </ScrollView>
    </SafeAreaView>
  </Modal>
}

export function CustomerProfile({ account, openAdmin }: { account: Account; openAdmin: () => void }) {
  const api = account.api!
  const [person, setPerson] = useState<ProfileData>()
  const [revision, setRevision] = useState(0)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  const [updated, setUpdated] = useState(false)
  useEffect(() => {
    let active = true
    setError('')
    setPerson(undefined)
    api.profile().then(value => { if (active) setPerson(value) }).catch(e => {
      if (active) setError(e instanceof ApiError && [404, 405].includes(e.status)
        ? 'Profile editing is unavailable on this server.'
        : 'Couldn’t load your profile. Check your connection.')
    })
    return () => { active = false }
  }, [api, revision])
  return <View style={s.card}>
    {person ? <>
      <Identity person={person} />
      <DetailsView person={person} />
      {updated && <Text accessibilityLiveRegion="polite" style={s.hint}>Changes saved</Text>}
      <Action label="Edit profile" secondary onPress={() => { setUpdated(false); setEditing(true) }} />
      {person.role === 'admin' && <Pressable accessibilityRole="button" style={s.admin} onPress={openAdmin}>
        <Icon3D name="meetings" size={40} />
        <Text style={[s.label, { flex: 1, color: c.white }]}>Admin · Customers</Text>
        <Feather name="chevron-right" size={20} color={c.white} />
      </Pressable>}
      {editing && <Editor mode="self" api={api} person={person} fixture={account.fixture} close={() => setEditing(false)}
        saved={next => { setPerson(next); setUpdated(true); setEditing(false) }} />}
    </> : error ? <>
      {!!account.email && <Text selectable style={s.label}>{account.email}</Text>}
      <Text accessibilityRole="alert" style={s.hint}>{error}</Text>
      <Action label="Reload profile" secondary onPress={() => setRevision(n => n + 1)} />
    </> : <ActivityIndicator accessibilityLabel="Loading profile" color={c.accent} />}
  </View>
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 16, paddingBottom: 40 },
  card: { padding: 16, gap: 16, borderRadius: 24, backgroundColor: c.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatar: { width: 54, height: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: c.accentSoft },
  initials: { fontSize: type.heading, color: c.accent, fontWeight: '700' },
  name: { fontSize: type.body, fontWeight: '700', color: c.ink, letterSpacing: -.2 },
  hint: { color: c.muted, fontSize: type.caption, lineHeight: 20 },
  fields: { gap: 12, paddingTop: 16, borderTopColor: c.border, borderTopWidth: StyleSheet.hairlineWidth },
  label: { color: c.ink, fontSize: type.body, fontWeight: '600' },
  input: { minHeight: 52, paddingHorizontal: 16, borderRadius: 14, borderColor: c.border, borderWidth: 1, backgroundColor: c.surface, color: c.ink, fontSize: type.body },
  choice: { flex: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center', backgroundColor: c.accentSoft, borderRadius: 14 },
  heading: { color: c.ink, fontSize: type.heading, fontWeight: '700', letterSpacing: -.2 },
  admin: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, backgroundColor: c.navy, borderRadius: 15 },
})
