import React, { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { colors as c, space } from '../theme/tokens'
import { Action } from '../components/Action'
import { ApiError, type createApi } from '../services/api'
import type { Persona, Message, Note, Turn } from '../types/contract'
import { Voice } from '../components/Voice'

export type Tab = 'Home' | 'Chat' | 'Memory' | 'Profile'
type Props = {
  tab: Exclude<Tab, 'Profile'>
  navigate: (tab: Tab) => void
  api: ReturnType<typeof createApi>
  persona: Persona
  choose: (persona: Persona) => void
  fixture: boolean
}

const names = { companion: 'Companion', coach: 'Career Coach' }
const personas = ['companion', 'coach'] as const

function explain(e: unknown) {
  if (e instanceof ApiError) {
    switch (e.status) {
      case 400: return 'Check the text or recording and try again.'
      case 404: return 'This note is no longer available. Choose another note.'
      case 413: return 'Recording too large. Try a shorter one.'
      case 429: return 'Usage limit reached. Please try again later.'
      case 500: return 'Something went wrong on our side. Please try again.'
      case 503: return 'Replies are unavailable right now. Try again later.'
      case 401: return 'Session expired.'
    }
  }
  return 'Couldn’t confirm the request. Reopen this tab to check before sending again.'
}

function useTask() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  async function run(task: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try { await task() }
    catch (e) { setError(explain(e)) }
    finally { lock.current = false; setBusy(false) }
  }
  return { busy, run, error }
}

function Link({ label, onPress, disabled, danger }: {
  label: string; onPress: () => void; disabled?: boolean; danger?: boolean
}) {
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
    style={({ pressed }) => [s.link, { opacity: pressed || disabled ? .45 : 1 }]}>
    <Text style={[s.bold, danger && s.error]}>{label}</Text>
  </Pressable>
}

function Notice({ text }: { text: string }) {
  return text ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.error}>{text}</Text> : null
}

function confirm(title: string, body: string, action: () => void) {
  Alert.alert(title, body, [{ text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: action }])
}

function NoteList({ api, select }: Pick<Props, 'api'> & { select?: (note: Note) => void }) {
  const [notes, setNotes] = useState<Note[]>([])
  const [draft, setDraft] = useState('')
  const [query, setQuery] = useState('')
  const [loaded, setLoaded] = useState(false)
  const { busy, error, run } = useTask()
  const load = () => run(async () => {
    setNotes((await api.notes()).items)
    setLoaded(true)
  })
  useEffect(() => { void load() }, [api])
  const value = draft.trim()
  const length = [...value].length
  const filtered = notes.filter(n => n.text.toLowerCase().includes(query.trim().toLowerCase()))
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.page}>
    <Text style={s.title}>{select ? 'Share one note' : 'Saved notes'}</Text>
    <Text style={s.body}>{select ? 'This note goes with your next message only. Its text may appear in chat history.'
      : 'Both assistants can use a note when you choose to share it.'}</Text>
    {!select && <View style={s.card}>
      <TextInput accessibilityLabel="New note" multiline style={s.input} editable={!busy}
        placeholder="Keys in the top drawer" placeholderTextColor={c.muted} value={draft} onChangeText={setDraft} />
      <View style={s.between}>
        <Text style={length > 500 ? s.error : s.caption}>{length} / 500</Text>
        <Action label="Save note" disabled={busy || !loaded || !length || length > 500}
          onPress={() => run(async () => {
            const note = await api.addNote(value)
            setNotes([note, ...notes]); setDraft(''); setQuery('')
          })} />
      </View>
    </View>}
    <TextInput accessibilityLabel="Search notes" style={s.input} placeholderTextColor={c.muted}
      placeholder="Search saved notes" value={query} onChangeText={setQuery} />
    <Notice text={error} />
    {busy && <ActivityIndicator color={c.accent} />}
    {!!error && <Link label="Reload notes" onPress={load} disabled={busy} />}
    {loaded && !filtered.length && <Text style={s.body}>{query ? 'No matching notes.' : 'No notes saved yet.'}</Text>}
    {filtered.map(note => <View style={s.card} key={note.id}>
      <Text selectable style={s.text}>{note.text}</Text>
      <View style={s.between}>
        <Text style={s.caption}>{new Date(note.createdAt).toLocaleDateString()}</Text>
        {select ? <Link label="Use once" onPress={() => select(note)} /> :
          <Link label="Delete" disabled={busy} danger onPress={() => confirm('Delete this note?',
            'Existing copies in chat will remain.', () => run(async () => {
              await api.deleteNote(note.id)
              setNotes(notes.filter(n => n.id !== note.id))
            }))} />}
      </View>
    </View>)}
  </ScrollView>
}

function Conversation({ api, persona, fixture }: Props) {
  const [history, setHistory] = useState<Message[]>([])
  const [loaded, setLoaded] = useState(false)
  const [draft, setDraft] = useState('')
  const [note, setNote] = useState<Note>()
  const [picking, setPicking] = useState(false)
  const [voice, setVoice] = useState(false)
  const list = useRef<ScrollView>(null)
  const { busy, error, run } = useTask()
  const load = () => run(async () => {
    setHistory((await api.messages(persona)).items)
    setLoaded(true)
  })
  useEffect(() => { void load() }, [api, persona])
  function append(turn: Turn) {
    setHistory(items => [...items, turn.user, turn.assistant].slice(-50))
    setNote(undefined)
  }
  if (picking) return <>
    <Link label="Back to chat" onPress={() => setPicking(false)} />
    <NoteList api={api} select={n => { setNote(n); setPicking(false) }} />
  </>
  const value = draft.trim()
  const length = [...value].length
  if (voice) return <Voice fixture={fixture} close={() => setVoice(false)} note={note?.text}
    send={async file => {
      try {
        const turn = await api.voice(persona, file, note?.id)
        append(turn)
        return turn
      } catch (e) { throw new Error(explain(e)) }
    }} />
  return <View style={s.chat}>
    <View style={s.between}>
      <Link label={note ? 'Remove note' : '+ Add a note'} disabled={busy}
        onPress={() => note ? setNote(undefined) : setPicking(true)} />
      <Link label="Clear chat" danger disabled={busy || !history.length}
        onPress={() => confirm('Clear ' + names[persona] + ' chat?', 'Saved notes and the other chat will stay.',
          () => run(async () => { await api.clearChat(persona); setHistory([]) }))} />
    </View>
    {note && <Text numberOfLines={2} style={s.caption}>Next message only · {note.text}</Text>}
    <ScrollView ref={list} contentContainerStyle={s.thread} keyboardShouldPersistTaps="handled"
      onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}>
      {loaded && !history.length && <View style={s.card}>
        <Text style={s.heading}>{persona === 'coach' ? 'What are you working toward?' : 'How’s your day going?'}</Text>
        <Text style={s.body}>Write in English or Hinglish, or send a short voice note.</Text>
      </View>}
      {history.map(item => {
        const mine = item.role === 'user'
        return <View key={item.id} style={[s.bubble, mine ? s.mine : s.theirs]}>
          <Text style={[s.caption, mine && s.light]}>{mine ? 'You' : names[persona]} · {new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
          <Text selectable style={[s.text, mine && s.light]}>{item.text}</Text>
        </View>
      })}
      {busy && <ActivityIndicator color={c.accent} />}
    </ScrollView>
    <Notice text={error} />
    {error && !busy ? <Link label="Reload chat" onPress={load} /> : null}
    <Text style={s.caption}>{fixture ? 'Local sample replies · No live AI' : 'Sending shares text, recent chat and any selected note with the provider.'}</Text>
    <TextInput style={s.input} placeholder="Write a message…" accessibilityLabel="Message"
      placeholderTextColor={c.muted} value={draft} editable={!busy} multiline onChangeText={setDraft} />
    <View style={s.between}>
      <Link label="Voice note" disabled={busy || !loaded} onPress={() => setVoice(true)} />
      <Text style={length > 2000 ? s.error : s.caption}>{length} / 2000</Text>
      <Action label="Send" disabled={!loaded || busy || !length || length > 2000} onPress={() => run(async () => {
        append(await api.chat(persona, value, note?.id))
        setDraft('')
      })} />
    </View>
  </View>
}

export function Workspace(props: Props) {
  const { tab, choose, navigate, persona } = props
  if (tab === 'Memory') return <NoteList api={props.api} />
  if (tab === 'Chat') return <>
    <View style={s.tabs}>{personas.map(p => <Pressable key={p} accessibilityRole="tab"
      accessibilityState={{ selected: p === persona }} onPress={() => choose(p)}
      style={[s.tab, p === persona && s.selected]}>
      <Text style={[s.bold, p === persona && s.light]}>{names[p]}</Text>
    </Pressable>)}</View>
    <Conversation key={persona} {...props} />
  </>
  return <ScrollView contentContainerStyle={s.page}>
    <Text style={s.eyebrow}>YOUR SPACE</Text>
    <Text style={s.title}>Good to have you here.</Text>
    <Text style={s.body}>Choose a conversation. Each has its own history.</Text>
    {personas.map(p => <View key={p} style={[s.card, p === 'companion' && s.selected]}>
      <Text style={[s.heading, p === 'companion' && s.light]}>{names[p]}</Text>
      <Text style={[s.body, p === 'companion' && s.light]}>{p === 'coach' ? 'Talk through a career goal or your next step.' : 'Make a little room for your day.'}</Text>
      <Action label={'Open ' + names[p]} secondary={p === 'companion'} onPress={() => { choose(p); navigate('Chat') }} />
    </View>)}
    <Action label="View saved notes" secondary onPress={() => navigate('Memory')} />
  </ScrollView>
}

const s = StyleSheet.create({
  page: { padding: space.md, gap: 16, paddingBottom: 30 },
  title: { fontSize: 34, fontWeight: '700', color: c.ink, letterSpacing: -1 },
  heading: { fontSize: 23, fontWeight: '700', color: c.ink, letterSpacing: -.5 },
  eyebrow: { color: c.accent, fontWeight: '700', fontSize: 12, letterSpacing: 2 },
  body: { fontSize: 16, lineHeight: 23, color: c.muted },
  caption: { fontSize: 13, color: c.muted, flexShrink: 1 },
  card: { backgroundColor: c.surface, padding: 19, gap: 12, borderRadius: 22 },
  input: { color: c.ink, backgroundColor: c.surface, minHeight: 50, maxHeight: 100,
    borderWidth: 1, borderColor: c.border, padding: 12, borderRadius: 14, fontSize: 16 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  link: { alignItems: 'center', justifyContent: 'center', minHeight: 46, paddingHorizontal: 5 },
  bold: { color: c.accent, fontWeight: '700', fontSize: 15 },
  error: { color: c.danger, fontSize: 14 },
  tabs: { marginTop: 10, marginHorizontal: 16, backgroundColor: c.accentSoft, flexDirection: 'row', borderRadius: 16, padding: 4 },
  tab: { flex: 1, minHeight: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  selected: { backgroundColor: c.accent },
  chat: { flex: 1, paddingHorizontal: 16, gap: 6, paddingBottom: 8 },
  thread: { gap: 12, paddingVertical: 14 },
  bubble: { maxWidth: '88%', borderRadius: 19, gap: 6, padding: 14 },
  mine: { alignSelf: 'flex-end', backgroundColor: c.accent, borderBottomRightRadius: 4 },
  theirs: { alignSelf: 'flex-start', backgroundColor: c.surface, borderBottomLeftRadius: 4 },
  text: { color: c.ink, fontSize: 16, lineHeight: 23 },
  light: { color: c.white },
})
