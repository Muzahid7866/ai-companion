import React, { useEffect, useState } from 'react'
import { ActivityIndicator, AppState, Keyboard, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { Text, TextInput } from '../components/Text'
import Feather from '@expo/vector-icons/Feather'
import { Action } from '../components/Action'
import { useBack } from '../hooks/useBack'
import { ApiError, type createApi } from '../services/api'
import type { Directory, Entry } from '../services/profile'
import { colors as c } from '../theme/tokens'
import { DetailsView, Editor, Identity } from './CustomerProfile'

export function Admin({ api, close, demo }: {
  api: ReturnType<typeof createApi>; close: () => void; demo: boolean
}) {
  const [input, setInput] = useState('')
  const [request, setRequest] = useState({ query: '', offset: 0 })
  const [page, setPage] = useState<Directory>()
  const [error, setError] = useState('')
  const [expanded, setExpanded] = useState<string>()
  const [editing, setEditing] = useState<Entry | 'new'>()
  const [notice, setNotice] = useState('')
  const [foreground, setForeground] = useState(AppState.currentState === 'active')
  useBack(true, () => expanded ? setExpanded(undefined) : close())
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      setForeground(state === 'active')
      if (state !== 'active') { setPage(undefined); setExpanded(undefined) }
    })
    return () => sub.remove()
  }, [])
  useEffect(() => {
    if (!foreground) return
    let active = true
    setPage(undefined)
    setExpanded(undefined)
    setError('')
    api.customers(request.query, request.offset).then(result => {
      if (!active) return
      if (!result.items.length && request.offset > 0) setRequest({ ...request, offset: 0 })
      else setPage(result)
    }).catch(e => {
      if (active) setError(e instanceof ApiError && e.status === 403
        ? 'Administrator access is required.' : 'Couldn’t load customers. Check your connection.')
    })
    return () => { active = false }
  }, [api, request, foreground])
  function search(query: string) {
    Keyboard.dismiss()
    setNotice('')
    setRequest({ query: query.trim(), offset: 0 })
  }
  const visible = page && foreground ? page : undefined
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.page}>
    <View style={s.row}>
      <Pressable accessibilityRole="button" onPress={close} style={s.button}>
        <Feather name="arrow-left" size={18} color={c.accent} />
        <Text style={s.link}>Profile</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Refresh customers"
        onPress={() => setRequest({ ...request })} style={s.button}>
        <Feather name="refresh-cw" size={19} color={c.accent} />
      </Pressable>
    </View>
    <View style={s.banner}>
      <Text style={s.eyebrow}>{demo ? 'DEMO ADMIN' : 'ADMIN'}</Text>
      <Text accessibilityRole="header" style={s.title}>Customers</Text>
      <Text style={s.sub}>{visible ? visible.total + ' records' : 'Directory'} · Admins excluded</Text>
    </View>
    {visible && <Action label="Add customer" onPress={() => setEditing('new')} />}
    {!!notice && <Text accessibilityLiveRegion="polite" style={s.link}>{notice}</Text>}
    {editing && <Editor api={api} fixture={demo} mode="admin" person={editing === 'new' ? undefined : editing}
      close={() => setEditing(undefined)} saved={() => {
        if (editing === 'new') { setInput(''); search('') }
        else setRequest({ ...request })
        setNotice(editing === 'new' ? 'Customer added' : 'Changes saved')
        setEditing(undefined)
      }} />}
    <View style={s.search}>
      <TextInput accessibilityLabel="Search customers" placeholder="Name, email, phone or city"
        placeholderTextColor={c.muted} style={s.input} value={input} autoCapitalize="none" autoCorrect={false}
        maxLength={100} onChangeText={setInput} returnKeyType="search" onSubmitEditing={() => search(input)} />
      {!!(input || request.query) && <Pressable accessibilityRole="button" accessibilityLabel="Clear search"
        onPress={() => { setInput(''); search('') }} style={s.button}><Feather name="x" size={18} color={c.muted} /></Pressable>}
      <Pressable accessibilityRole="button" accessibilityLabel="Run customer search"
        onPress={() => search(input)} style={s.button}><Feather name="search" size={20} color={c.accent} /></Pressable>
    </View>
    {!!error && <Text accessibilityRole="alert" style={{ color: c.danger }}>{error}</Text>}
    {!error && !visible && <ActivityIndicator color={c.accent} />}
    {visible && <>
      <Text accessibilityLiveRegion="polite" style={s.hint}>{visible.matching
        ? (visible.offset + 1) + '–' + (visible.offset + visible.items.length) + ' of ' + visible.matching
        : request.query ? 'No matching customers.' : 'New customers appear here after registration.'}
        {request.query ? ' · “' + request.query + '”' : ''}
      </Text>
      {visible.items.map(person => <View key={person.id} style={s.card}>
        <Pressable accessibilityRole="button" accessibilityLabel={'View details for ' + person.email}
          accessibilityState={{ expanded: expanded === person.id }}
          onPress={() => setExpanded(expanded === person.id ? undefined : person.id)} style={s.row}>
          <View style={{ flex: 1 }}><Identity person={person} /></View>
          <Feather name={expanded === person.id ? 'chevron-up' : 'chevron-down'} size={19} color={c.accent} />
        </Pressable>
        <Text style={s.hint}>{person.source === 'manual' ? 'Manual contact · No login' : 'Registered account'}</Text>
        {expanded === person.id && <>
          <DetailsView person={person} />
          <Action secondary label="Edit customer" onPress={() => setEditing(person)} />
        </>}
      </View>)}
      {visible.matching > 20 && <View style={s.row}>
        <Action secondary label="Previous" disabled={!visible.offset}
          onPress={() => setRequest({ ...request, offset: Math.max(0, visible.offset - 20) })} />
        <Action label="Next" disabled={visible.offset + visible.items.length >= visible.matching}
          onPress={() => setRequest({ ...request, offset: visible.offset + 20 })} />
      </View>}
    </>}
  </ScrollView>
}

const s = StyleSheet.create({
  page: { gap: 14, paddingHorizontal: 20, paddingBottom: 32 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  button: { minWidth: 44, minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  banner: { padding: 20, borderRadius: 20, backgroundColor: c.navy, gap: 6 },
  eyebrow: { color: '#CBD3E0', letterSpacing: 1.5, fontWeight: '700', fontSize: 12 },
  title: { color: c.white, fontWeight: '700', fontSize: 30, letterSpacing: -.2 },
  sub: { color: '#CBD3E0', fontSize: 14 },
  link: { color: c.accent, fontWeight: '600', fontSize: 16 },
  hint: { color: c.muted, fontSize: 14 },
  search: { flexDirection: 'row', alignItems: 'center', backgroundColor: c.surface, borderRadius: 16, borderWidth: 1, borderColor: c.border },
  input: { flex: 1, color: c.ink, minHeight: 50, paddingLeft: 14, fontSize: 15 },
  card: { backgroundColor: c.surface, padding: 15, gap: 14, borderWidth: 1, borderColor: c.border, borderRadius: 18 },
})
