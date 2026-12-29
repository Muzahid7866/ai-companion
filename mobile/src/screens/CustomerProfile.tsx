import React, { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import { Action } from '../components/Action'
import type { Account } from '../hooks/useSession'
import { colors as c } from '../theme/tokens'
import { ApiError, type createApi } from '../services/api'
import { cleanDetails, detailsError, initials, languages, type Customer, type Details, type ProfileData } from '../services/profile'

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

export function DetailsView({ person }: { person: Customer }) {
  return <View style={s.fields}>
    {[
      ['Phone', person.phone || 'Not added'], ['City', person.city || 'Not added'],
      ['Language', person.language],
      ['Joined', new Date(person.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })],
    ].map(([key, value]) => <View key={key} style={s.row}>
      <Text style={[s.hint, { width: 96 }]}>{key}</Text>
      <Text selectable style={[s.label, { flex: 1, textAlign: 'right' }]}>{value}</Text>
    </View>)}
  </View>
}

function Editor({ api, person, close, saved, fixture }: {
  api: Api; person: ProfileData; close: () => void; saved: (next: ProfileData) => void; fixture: boolean
}) {
  const [draft, setDraft] = useState<Details>(() => cleanDetails(person))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const issue = detailsError(draft)
  const changed = JSON.stringify(cleanDetails(draft)) !== JSON.stringify(cleanDetails(person))
  function cancel() {
    if (lock.current) return
    if (!changed) return close()
    Alert.alert('Discard changes?', 'Your saved details will stay the same.', [
      { text: 'Keep editing', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: close },
    ])
  }
  async function save() {
    if (lock.current || issue || !changed) return
    lock.current = true
    setBusy(true)
    try {
      saved(await api.saveProfile(draft))
    } catch (e) {
      setError(e instanceof ApiError && e.status === 400 ? 'Check your details and try again.'
        : 'Save not confirmed. Reopen Profile to check before retrying.')
    } finally { lock.current = false; setBusy(false) }
  }
  return <Modal visible animationType="slide" onRequestClose={cancel}>
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.page}>
        <Text accessibilityRole="header" style={s.heading}>Edit profile</Text>
        <Text style={s.hint}>Signed in as {person.email}</Text>
        <Text style={s.hint}>{fixture ? 'Local demo. Use fictional details only. ' : ''}These fields are optional. Account administrators can see them.</Text>
        {(['name', 'phone', 'city'] as const).map(key => {
          const label = { name: 'Full name', phone: 'Phone number', city: 'City' }[key]
          return <View key={key} style={{ gap: 6 }}>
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
        {!!(issue || error) && <Text accessibilityRole="alert" style={{ color: c.danger }}>{issue || error}</Text>}
        <Action label="Save changes" onPress={save} loading={busy} disabled={!!issue || !changed} />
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
        <Feather name="users" size={21} color={c.white} />
        <Text style={[s.label, { flex: 1, color: c.white }]}>Admin · Customers</Text>
        <Feather name="chevron-right" size={20} color={c.white} />
      </Pressable>}
      {editing && <Editor api={api} person={person} fixture={account.fixture} close={() => setEditing(false)}
        saved={next => { setPerson(next); setUpdated(true); setEditing(false) }} />}
    </> : error ? <>
      {!!account.email && <Text selectable style={s.label}>{account.email}</Text>}
      <Text accessibilityRole="alert" style={s.hint}>{error}</Text>
      <Action label="Reload profile" secondary onPress={() => setRevision(n => n + 1)} />
    </> : <ActivityIndicator accessibilityLabel="Loading profile" color={c.accent} />}
  </View>
}

const s = StyleSheet.create({
  page: { padding: 22, gap: 16, paddingBottom: 40 },
  card: { padding: 18, gap: 14, borderRadius: 20, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 54, height: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: c.accentSoft },
  initials: { fontSize: 20, color: c.accent, fontWeight: '700' },
  name: { fontSize: 19, fontWeight: '700', color: c.ink, letterSpacing: -.4 },
  hint: { color: c.muted, fontSize: 14, lineHeight: 20 },
  fields: { gap: 13, paddingTop: 14, borderTopColor: c.border, borderTopWidth: StyleSheet.hairlineWidth },
  label: { color: c.ink, fontSize: 15, fontWeight: '600' },
  input: { minHeight: 52, paddingHorizontal: 14, borderRadius: 14, borderColor: c.border, borderWidth: 1, backgroundColor: c.surface, color: c.ink, fontSize: 16 },
  choice: { flex: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center', backgroundColor: c.accentSoft, borderRadius: 14 },
  heading: { color: c.ink, fontSize: 30, fontWeight: '700', letterSpacing: -1 },
  admin: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, backgroundColor: c.navy, borderRadius: 15 },
})
