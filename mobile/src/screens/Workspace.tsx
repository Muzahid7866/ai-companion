import { SectionCover } from '../components/SectionCover'
import React, { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Image, Keyboard, RefreshControl, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native'
import { colors as c, type } from '../theme/tokens'
import { Chips, confirm, explain, Header, Link, Menu, Notice, ui, useTask } from '../components/ui'
import { GoalProgress, Goals } from './Goals'
import { Mood, MoodCard } from './Mood'
import { HabitCard, Progress } from './Progress'
import type { FocusSave } from '../hooks/useFocusSave'
import { Action } from '../components/Action'
import { ApiError, type createApi } from '../services/api'
import { categories, type Category, type Feedback, type Goal, type Persona, type Message, type Note, type Turn } from '../types/contract'
import { HomeTools } from '../components/HomeTools'
import { ToolBar, Tools, type Tool, type JournalState } from './Tools'
import { freshFocus, toggleFocus, timeLeft, type Focus } from '../services/focus'
import { Voice } from '../components/Voice'
import { useBack } from '../hooks/useBack'
import type { Agree } from '../hooks/useConsent'
import type { Drafts, Change } from '../services/drafts'
import { dayLabel, findNotes, noteOrders, preview, type NoteOrder } from '../services/history'
import Feather from '@expo/vector-icons/Feather'

export type Tab = 'Home' | 'Chat' | 'Goals' | 'Memory' | 'Profile' | 'Mood' | 'Progress' | 'Tools'
type Props = {
  journal: JournalState
  focus: Focus
  update: (focus: Focus) => void
  motion: boolean
  saved: FocusSave
  tab: Exclude<Tab, 'Profile'>
  navigate: (tab: Tab) => void
  api: ReturnType<typeof createApi>
  persona: Persona
  choose: (persona: Persona) => void
  fixture: boolean
  drafts: Drafts
  edit: (change: Change) => void
  typing: boolean
  showPreviews: boolean
  agree: Agree
}

const names = { companion: 'Companion', coach: 'Career Coach' }
const personas = ['companion', 'coach'] as const
const categoryNames: Record<Category, string> = { general: 'General', personal: 'Personal', work: 'Work', study: 'Study', home: 'Home', ideas: 'Ideas' }
const categoryOptions = categories.map(value => ({ value, label: categoryNames[value] }))
const filterOptions = [{ value: 'all' as const, label: 'All' }, ...categoryOptions]

/** Edits one saved note. The parent keeps the list. */
function NoteEditor({ note, api, close, saved }: { note: Note; api: Props['api']; close: () => void; saved: (note: Note) => void }) {
  const [text, setText] = useState(note.text)
  const [category, setCategory] = useState<Category>(note.category ?? 'general')
  const { busy, error, run } = useTask()
  const length = [...text.trim()].length
  const changed = text.trim() !== note.text || category !== (note.category ?? 'general')
  function leave() {
    if (busy) return
    if (changed) confirm('Discard changes?', 'This note isn’t saved yet.', close, 'Discard')
    else close()
  }
  useBack(true, leave)
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ui.page}>
    <Header title="Edit note" back={leave} disabled={busy} />
    <View style={s.card}>
      <TextInput accessibilityLabel="Note text" multiline editable={!busy} value={text} onChangeText={setText}
        style={[s.input, { minHeight: 110, maxHeight: 220, textAlignVertical: 'top' }]} />
      <Text style={length > 500 ? s.error : s.caption}>{length} / 500</Text>
      <Chips scrollable label="Category" options={categoryOptions} value={category} onChange={setCategory} disabled={busy} />
      <Text style={s.caption}>Copies already sent in chat keep the old text.</Text>
      <Notice text={error} />
      <Action label="Save changes" loading={busy} disabled={!changed || !length || length > 500}
        onPress={() => run(async () => { saved(await api.changeNote(note.id, { text: text.trim(), category })) })} />
    </View>
  </ScrollView>
}

type NoteActions = { select: (note: Note) => void; attach?: never } |
  { select?: never; attach: (persona: Persona, note: Note) => void }

function NoteList({ api, select, attach, drafts, edit }: Pick<Props, 'api' | 'drafts' | 'edit'> & NoteActions) {
  const [notes, setNotes] = useState<Note[]>([])
  const [order, setOrder] = useState<NoteOrder>('Newest first')
  const [refreshing, setRefreshing] = useState(false)
  const draft = drafts.memory
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<Category>('general')
  const [filter, setFilter] = useState<Category | 'all'>('all')
  const [editing, setEditing] = useState<Note>()
  const replace = (saved: Note) => setNotes(list => list.map(item => item.id === saved.id ? saved : item))
  const [loaded, setLoaded] = useState(false)
  const { busy, error, run } = useTask()
  const load = () => run(async () => {
    setNotes((await api.notes()).items)
    setLoaded(true)
  })
  useEffect(() => { void load() }, [api])
  const value = draft.trim()
  const length = [...value].length
  const filtered = React.useMemo(() => findNotes(notes, query, order)
    .filter(note => filter === 'all' || (note.category ?? 'general') === filter), [notes, query, order, filter])
  function pickRecipient(note: Note) {
    Alert.alert('Attach to which chat?', 'Review the note in chat before sending. It will be used for one message only.', [
      { text: 'Cancel', style: 'cancel' },
      ...personas.map(p => ({ text: names[p], onPress: () => attach?.(p, note) })),
    ])
  }
  if (editing) return <NoteEditor note={editing} api={api} close={() => setEditing(undefined)}
    saved={note => { replace(note); setEditing(undefined) }} />
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.page}
    refreshControl={<RefreshControl refreshing={refreshing} colors={[c.accent]} enabled={!busy}
      onRefresh={() => {
        setRefreshing(true)
        void load().finally(() => setRefreshing(false))
      }} />}>
    <SectionCover title={select ? 'Share one note' : 'Saved notes'} icon="bookmark"
      detail={select ? 'Only your next message will use this note. Its text may appear in chat history.'
        : 'Only notes you attach are shared with a chat.'} />
    {!select && <View style={s.card}>
      <TextInput accessibilityLabel="New note" multiline style={s.input} editable={!busy}
        placeholder="Keys in the top drawer" placeholderTextColor={c.muted} value={draft}
        onChangeText={text => edit({ key: 'memory', text })} />
      {length > 0 && <Chips scrollable label="Category" options={categoryOptions} value={category} onChange={setCategory} disabled={busy} />}
      <View style={s.between}>
        <Text style={length > 500 ? s.error : s.caption}>{length} / 500</Text>
        <Action label="Save note" disabled={busy || !loaded || !length || length > 500}
          onPress={() => run(async () => {
            const note = await api.addNote(value, category)
            setNotes([note, ...notes])
            setCategory('general')
            setFilter('all')
            edit({ key: 'memory', text: '', previous: draft })
            setQuery('')
          })} />
      </View>
    </View>}
    <View style={[s.row, s.search]}>
      <Feather name="search" size={18} color={c.muted} />
      <TextInput accessibilityLabel="Search notes" style={{ flex: 1, minHeight: 48, color: c.ink, fontSize: type.body }} placeholderTextColor={c.muted}
        placeholder="Search saved notes" value={query} onChangeText={setQuery} />
      {query !== '' && <Link label="Clear" onPress={() => setQuery('')} />}
    </View>
    {notes.some(note => note.category && note.category !== 'general') &&
      <Chips scrollable label="Filter by category" options={filterOptions} value={filter} onChange={setFilter} />}
    {loaded && notes.length > 0 && <View style={s.between}>
      <Text style={s.caption} accessibilityLiveRegion="polite">
        {filtered.length} {filtered.length === 1 ? 'note' : 'notes'}
      </Text>
      {notes.length > 1 && <Pressable accessibilityRole="button" accessibilityLabel={'Sort notes, ' + order}
        style={[s.row, { minHeight: 44 }]} onPress={() => Alert.alert('Sort notes', undefined,
          noteOrders.map(option => ({ text: option, onPress: () => setOrder(option) })), { cancelable: true })}>
        <Feather name="sliders" size={15} color={c.accent} />
        <Text style={s.bold}>{order}</Text>
      </Pressable>}
    </View>}
    <Notice text={error} />
    {busy && !refreshing && <ActivityIndicator color={c.accent} />}
    {!!error && <Link label="Reload notes" onPress={load} disabled={busy} />}
    {loaded && !filtered.length && <Text style={s.body}>{query || filter !== 'all' ? 'No matching notes.' : 'No notes saved yet.'}</Text>}
    {filtered.map(note => <View style={s.card} key={note.id}>
      <View style={[s.row, { alignItems: 'flex-start' }]}>
        <Text selectable style={[s.text, { flex: 1 }]}>{note.text}</Text>
        {!select && <Pressable accessibilityRole="button" accessibilityLabel={note.pinned ? 'Unpin note' : 'Pin note'}
          accessibilityState={{ selected: !!note.pinned }} disabled={busy} hitSlop={6} style={s.messageAction}
          onPress={() => run(async () => replace(await api.changeNote(note.id, { pinned: !note.pinned })))}>
          <Feather name="map-pin" size={18} color={note.pinned ? c.accent : c.muted} />
        </Pressable>}
      </View>
      <View style={s.between}>
        <Text style={s.caption}>{note.pinned ? 'Pinned · ' : ''}{note.category && note.category !== 'general' ? categoryNames[note.category] + ' · ' : ''}{new Date(note.createdAt).toLocaleDateString()}</Text>
        {select ? <Link label="Use once" onPress={() => select(note)} /> : <>
          <Link label="Edit" disabled={busy} onPress={() => setEditing(note)} />
          <Link label="Attach" disabled={busy} onPress={() => pickRecipient(note)} />
          <Link label="Delete" disabled={busy} danger onPress={() => confirm('Delete this note?',
            'Existing copies in chat will remain.', () => run(async () => {
              await api.deleteNote(note.id)
              setNotes(list => list.filter(n => n.id !== note.id))
            }))} />
        </>}
      </View>
    </View>)}
  </ScrollView>
}

type ChatStart = { voice?: boolean; note?: Note; goal?: Goal }

function Conversation({ api, persona, fixture, drafts, edit, typing, navigate, start, agree }: Props & { start: ChatStart }) {
  const [history, setHistory] = useState<Message[]>([])
  const [outgoing, setOutgoing] = useState('')
  const [arriving, setArriving] = useState('')
  // One fact the AI thinks is worth keeping. Nothing is saved until the user taps Save.
  const [suggestion, setSuggestion] = useState<{ text: string; saved?: boolean }>()
  const [refreshing, setRefreshing] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const draft = drafts[persona]
  const setDraft = (text: string) => edit({ key: persona, text })
  const [note, setNote] = useState(start.note)
  // The API does not return attachment metadata with past messages.
  const [receipt, setReceipt] = useState<{ messageId: string; preview: string }>()
  const [goal, setGoal] = useState(start.goal)
  const [older, setOlder] = useState(false)
  const [menu, setMenu] = useState<Message>()
  const [found, setFound] = useState<Message[]>()
  const [starred, setStarred] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [picking, setPicking] = useState(false)
  const [voice, setVoice] = useState(!!start.voice)
  const [search, setSearch] = useState<string | null>(null)
  const searching = search !== null
  const visible = !searching ? history : found ?? []
  const query = (search ?? '').trim()
  useEffect(() => {
    setFound(undefined)
    setSearchError('')
    if (!searching || !query && !starred) return
    let active = true
    // Wait for a pause in typing, and ignore answers to an older search.
    const timer = setTimeout(() => {
      api.searchMessages(persona, query, starred).then(({ items }) => { if (active) setFound(items) },
        e => { if (active) setSearchError(explain(e)) })
    }, 350)
    return () => { active = false; clearTimeout(timer) }
  }, [api, persona, searching, query, starred])
  useBack(searching, () => setSearch(null))
  useBack(picking, () => setPicking(false))
  const list = useRef<ScrollView>(null)
  const followLatest = useRef(true)
  const [away, setAway] = useState(false)
  function jumpToLatest() {
    followLatest.current = true
    setAway(false)
    list.current?.scrollToEnd({ animated: true })
  }
  function positionThread() {
    if (searching) list.current?.scrollTo({ y: 0, animated: false })
    else if (followLatest.current) list.current?.scrollToEnd({ animated: false })
  }
  useEffect(() => {
    followLatest.current = true
    setAway(false)
    positionThread()
  }, [searching])
  const { busy, error, run } = useTask()
  const load = () => run(async () => {
    const page = await api.messages(persona)
    setHistory(page.items)
    setOlder(!!page.hasMore)
    setLoaded(true)
  })
  const loadOlder = () => run(async () => {
    // Before the request, because the loading spinner also changes the content size.
    followLatest.current = false
    const page = await api.messages(persona, history[0].id)
    setHistory(items => [...page.items, ...items])
    setOlder(!!page.hasMore)
  })
  function replace(saved: Message) {
    const swap = (items: Message[]) => items.map(item => item.id === saved.id ? saved : item)
    setHistory(swap)
    setFound(items => items && swap(items))
  }
  const change = (item: Message, value: { starred?: boolean; feedback?: Feedback }) =>
    run(async () => replace(await api.changeMessage(persona, item.id, value)))
  const removeMessage = (item: Message) => confirm('Delete this message?', 'Only this message is deleted. ' + names[persona] +
    ' won’t see it in later replies.', () => run(async () => {
    await api.deleteMessage(persona, item.id)
    const keep = (items: Message[]) => items.filter(other => other.id !== item.id)
    setHistory(keep)
    setReceipt(current => current?.messageId === item.id ? undefined : current)
    setFound(items => items && keep(items))
  }))
  async function refresh() {
    if (busy) return
    setRefreshing(true)
    try { await load() } finally { setRefreshing(false) }
  }
  function shareMessage(message: string) {
    Alert.alert('Share this message?', 'The selected text may contain personal details. Choose a destination on the next screen.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Continue', onPress: () => void Share.share({ message }).catch(() =>
        Alert.alert('Couldn’t open sharing', 'Long press the text to copy it instead.')) },
    ])
  }
  useEffect(() => { void load() }, [api, persona])
  function append(turn: Turn) {
    setHistory(items => [...items, turn.user, turn.assistant])
    if (note) setReceipt({ messageId: turn.user.id, preview: Array.from(note.text).slice(0, 64).join('') })
    setSuggestion(turn.suggestion ? { text: turn.suggestion } : undefined)
    setNote(undefined)
    setGoal(undefined)
  }
  if (picking) return <>
    <Link label="Back to chat" onPress={() => setPicking(false)} />
    <NoteList api={api} drafts={drafts} edit={edit} select={n => { setNote(n); setPicking(false) }} />
  </>
  const value = draft.trim()
  const length = [...value].length
  if (voice) return <Voice recipient={names[persona]} fixture={fixture} close={() => setVoice(false)} note={note?.text} goal={goal?.title}
    agree={() => agree('voice')} send={async file => {
      try {
        const turn = await api.voice(persona, file, note?.id, goal?.id)
        append(turn)
        return turn
      } catch (e) { throw new Error(explain(e)) }
    }} />
  function saveFromChat(text: string) {
    const open = () => {
      edit({ key: 'memory', text })
      navigate('Memory')
    }
    if (!drafts.memory || drafts.memory === text) return open()
    Alert.alert('Replace your note draft?', 'This replaces the unsaved text in Memory.', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Replace draft', onPress: open },
    ])
  }
  return <View style={s.chat}>
    {searching && <View style={{ gap: 6, marginTop: 10 }}>
      <View style={[s.row, s.search]}>
        <Feather name="search" size={18} color={c.muted} />
        <TextInput autoFocus accessibilityLabel="Search chat" placeholder="Search this chat"
          placeholderTextColor={c.muted} value={search} onChangeText={setSearch} autoCorrect={false}
          style={{ flex: 1, minHeight: 48, color: c.ink, fontSize: type.body }} returnKeyType="search" />
        <Link label="Done" onPress={() => { setSearch(null); setStarred(false) }} />
      </View>
      <Chips label="Messages to search" value={starred ? 'starred' : 'all'} onChange={value => setStarred(value === 'starred')}
        options={[{ value: 'all', label: 'All messages' }, { value: 'starred', label: 'Starred' }]} />
      <Text accessibilityLiveRegion="polite" style={s.caption}>
        {searchError || (!query && !starred ? 'Searches this whole chat.' : !found ? 'Searching…'
            : found.length === 50 ? 'Newest 50 matches' : found.length + (found.length === 1 ? ' match' : ' matches'))}
      </Text>
    </View>}
    {!typing && !searching && <View style={s.between}>
      <Link label={note ? 'Remove note' : '+ Add a note'} disabled={busy}
        onPress={() => note ? setNote(undefined) : setPicking(true)} />
      <Pressable accessibilityRole="button" accessibilityLabel="Search chat" style={s.control}
        disabled={busy || !loaded} onPress={() => setSearch('')}>
        <Feather name="search" size={19} color={c.accent} />
      </Pressable>
      <Link label="Clear chat" danger disabled={busy || !history.length}
        onPress={() => confirm('Clear ' + names[persona] + ' chat?', 'Saved notes and the other chat will stay.',
          () => run(async () => { await api.clearChat(persona); setHistory([]); setReceipt(undefined); setSuggestion(undefined); setOlder(false) }))} />
    </View>}
    {note && <Pressable accessibilityRole="button" accessibilityLabel="Review attached note"
      onPress={() => Alert.alert('Next message to ' + names[persona], note.text, [
        { text: 'Keep', style: 'cancel' },
        { text: 'Remove', onPress: () => setNote(undefined) },
      ])} disabled={busy} style={[s.row, { minHeight: 44 }]}>
      <Feather name="paperclip" size={16} color={c.accent} />
      <Text numberOfLines={2} style={s.caption}>Next message only · {note.text}</Text>
    </Pressable>}
    {goal && <Pressable accessibilityRole="button" accessibilityLabel="Review attached goal"
      onPress={() => Alert.alert('Next message to ' + names[persona], goal.title + '\n\nThe goal, its details and its steps go with this message.', [
        { text: 'Keep', style: 'cancel' },
        { text: 'Remove', onPress: () => setGoal(undefined) },
      ])} disabled={busy} style={[s.row, { minHeight: 44 }]}>
      <Feather name="target" size={16} color={c.accent} />
      <Text numberOfLines={2} style={s.caption}>Next message only · Goal: {goal.title}</Text>
    </Pressable>}
    <ScrollView ref={list} maintainVisibleContentPosition={{ minIndexForVisible: 1 }} contentContainerStyle={s.thread} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} enabled={!busy && !searching} colors={[c.accent]} />}
      onScrollBeginDrag={() => { followLatest.current = false }}
      onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
        if (searching) return
        const nearEnd = contentSize.height - contentOffset.y - layoutMeasurement.height < 80
        followLatest.current = nearEnd
        setAway(!nearEnd)
      }} scrollEventThrottle={100}
      onLayout={positionThread} onContentSizeChange={positionThread}>
      {older && !searching && <Link label={busy ? 'Loading…' : 'Load older messages'} disabled={busy} onPress={loadOlder} />}
      {searching && !visible.length && !!found && <Text style={s.body}>
        {!history.length ? 'No messages in this chat yet.' : starred && !query ? 'No starred messages yet. Tap the star on a message.' : 'No matching messages.'}
      </Text>}
      {loaded && !searching && !history.length && <View style={s.card}>
        <Text style={s.heading}>{persona === 'coach' ? 'What are you working toward?' : 'How’s your day going?'}</Text>
        <Text style={s.body}>Write in English or Hinglish, or send a short voice note.</Text>
        {!draft && (persona === 'coach'
          ? ['Help me prepare for an interview', 'Mujhe career change karna hai']
          : ['Let’s plan my day', 'Aaj ka din thoda mushkil tha']).map(prompt =>
          <Pressable key={prompt} accessibilityRole="button" style={s.prompt} onPress={() => setDraft(prompt)}>
            <Text style={[s.bold, { flex: 1 }]}>{prompt}</Text>
            <Feather name="arrow-up-right" size={18} color={c.accent} />
          </Pressable>)}
      </View>}
      {visible.map((item, index) => {
        const mine = item.role === 'user'
        const label = dayLabel(item, visible[index - 1])
        // One view per message, so loading older ones keeps the reading position.
        return <View key={item.id} style={{ gap: 12 }}>
          {!!label && <Text style={[s.caption, { textAlign: 'center' }]}>{label}</Text>}
          <View style={[s.bubble, mine ? s.mine : s.theirs]}>
          <View style={[s.between, { flexWrap: 'nowrap' }]}>
            <Text style={s.caption}>{mine ? 'You' : names[persona]} · {new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
          </View>
          {mine && receipt?.messageId === item.id && <View style={s.receipt}>
            <Feather name="bookmark" size={14} color={c.accent} />
            <Text numberOfLines={1} style={s.caption}>Note used · {receipt.preview}</Text>
          </View>}
          <Text selectable style={s.text}>{item.text}</Text>
          <View style={s.tools}>
              <Pressable accessibilityRole="button" accessibilityLabel={item.starred ? 'Remove star' : 'Star message'}
                accessibilityState={{ selected: !!item.starred, disabled: busy }} disabled={busy}
                onPress={() => change(item, { starred: !item.starred })} style={s.messageAction}>
                <Text style={{ fontSize: 17, color: c.accent }}>{item.starred ? '★' : '☆'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Message options"
                onPress={() => setMenu(item)} style={s.messageAction}>
                <Feather name="more-horizontal" size={17} color={c.muted} />
              </Pressable>
            {!mine && (['up', 'down'] as const).map(vote => <Pressable key={vote} accessibilityRole="button"
              accessibilityLabel={vote === 'up' ? 'Good reply' : 'Bad reply'} disabled={busy} style={s.messageAction}
              accessibilityState={{ selected: item.feedback === vote, disabled: busy }}
              onPress={() => change(item, { feedback: item.feedback === vote ? null : vote })}>
              <Feather name={vote === 'up' ? 'thumbs-up' : 'thumbs-down'} size={15} color={item.feedback === vote ? c.accent : c.muted} />
            </Pressable>)}
          </View>
        </View>
        </View>
      })}
      {outgoing ? <>
        <View style={[s.bubble, s.mine, { paddingBottom: 10 }]}>
          <Text style={s.caption}>You · Sending…</Text>
          <Text style={s.text}>{outgoing}</Text>
        </View>
        {arriving ? <View style={[s.bubble, s.theirs, { paddingBottom: 10 }]}>
          <Text style={s.caption}>{names[persona]} · Writing…</Text>
          <Text style={s.text}>{arriving}</Text>
        </View> : <View style={s.row}>
          <ActivityIndicator color={c.accent} />
          <Text accessibilityLiveRegion="polite" style={s.caption}>Waiting for {names[persona]}…</Text>
        </View>}
      </> : busy && !refreshing && <ActivityIndicator color={c.accent} />}
      {suggestion && !outgoing && !searching && <View style={[s.card, { padding: 14, gap: 6 }]}>
        <View style={s.row}>
          <Feather name={suggestion.saved ? 'check' : 'bookmark'} size={16} color={c.accent} />
          <Text accessibilityLiveRegion="polite" style={[s.bold, { flex: 1 }]}>{suggestion.saved ? 'Saved in Memory' : 'Remember this?'}</Text>
        </View>
        <Text style={s.text}>{suggestion.text}</Text>
        {!suggestion.saved && <View style={[s.row, { justifyContent: 'flex-end', gap: 14 }]}>
          <Link label="Not now" disabled={busy} onPress={() => setSuggestion(undefined)} />
          <Link label="Save note" disabled={busy} onPress={() => run(async () => {
            await api.addNote(suggestion.text)
            setSuggestion({ ...suggestion, saved: true })
          })} />
        </View>}
      </View>}
    </ScrollView>
    {menu && <Menu title={menu.text} close={() => setMenu(undefined)} items={[
      { label: 'Save as note', icon: 'bookmark', onPress: () => saveFromChat(menu.text) },
      { label: 'Share', icon: 'share-2', onPress: () => shareMessage(menu.text) },
      { label: 'Delete message', icon: 'trash-2', danger: true, onPress: () => removeMessage(menu) },
    ]} />}
    {away && !searching && <Pressable accessibilityRole="button" onPress={jumpToLatest} style={s.latest}>
      <Feather name="arrow-down" color={c.accent} size={16} />
      <Text style={s.bold}>Latest messages</Text>
    </Pressable>}
    <Notice text={error} />
    {error && !busy ? <Link label="Reload chat" onPress={load} /> : null}
    {!searching && <>
    <Text style={s.small}>{fixture ? 'Demo · Sample replies only' : 'Sending shares text, recent chat and any selected note or goal with the provider.'}</Text>
    {length > 0 && !outgoing && <Text style={length > 2000 ? s.error : s.caption}>{length} / 2000</Text>}
    <View style={s.composer}>
      <TextInput style={s.message} placeholder={'Message ' + names[persona]} accessibilityLabel="Message"
        placeholderTextColor={c.muted} value={outgoing ? '' : draft} editable={!busy} multiline onChangeText={setDraft} />
      <Pressable accessibilityRole="button" accessibilityLabel="Voice note" disabled={busy || !loaded}
        style={s.control} onPress={() => setVoice(true)}>
        <Feather name="mic" size={21} color={c.accent} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Send"
        style={[s.control, { backgroundColor: !loaded || busy || !length || length > 2000 ? c.border : c.accent }]}
        disabled={!loaded || busy || !length || length > 2000} onPress={() => run(async () => {
          // Cancel keeps the draft and the attached note.
          if (!await agree('chat')) return
          Keyboard.dismiss()
          followLatest.current = true
          setOutgoing(value)
          try {
            setSuggestion(undefined)
            append(await api.chat(persona, value, note?.id, goal?.id, piece => setArriving(shown => shown + piece)))
            edit({ key: persona, text: '', previous: draft })
          } catch (e) {
            if (e instanceof ApiError && e.status === 404) { setNote(undefined); setGoal(undefined) }
            throw e
          } finally { setOutgoing(''); setArriving('') }
        })}>
        <Feather name="arrow-up" size={23} color={!loaded || busy || !length || length > 2000 ? c.muted : c.white} />
      </Pressable>
    </View>
    </>}
  </View>
}

function Home({ api, drafts, edit, focus, update, motion, saved, persona, choose, navigate, startVoice, showPreviews, openGoal, openTools }: Props &
  { openTools: (tool?: Tool) => void; startVoice: () => void; openGoal: (goal: Goal) => void }) {
  const [goals, setGoals] = useState<Goal[]>()
  const [recent, setRecent] = useState<Partial<Record<Persona, Message>>>({})
  const [notes, setNotes] = useState<Note[]>()
  const [failed, setFailed] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [revision, refresh] = useState(0)
  useEffect(() => {
    let current = true
    setFailed(false)
    const requests = personas.map(async p => {
      const { items } = await api.messages(p)
      if (current) setRecent(last => ({ ...last, [p]: items.at(-1) }))
    })
    requests.push(api.goals().then(({ items }) => { if (current) setGoals(items.filter(goal => goal.status === 'active')) }))
    requests.push(api.notes().then(({ items }) => { if (current) setNotes(items) }))
    void Promise.allSettled(requests).then(results => {
      if (!current) return
      setFailed(results.some(r => r.status === 'rejected'))
      setRefreshing(false)
    })
    return () => { current = false }
  }, [api, revision])
  const now = new Date()
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening'
  const latest = [...personas].sort((a,b) => (recent[b]?.createdAt ?? '').localeCompare(recent[a]?.createdAt ?? ''))
  return <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={s.home}
    refreshControl={<RefreshControl refreshing={refreshing} colors={[c.accent]}
      onRefresh={() => { setRefreshing(true); refresh(r => r + 1) }} />}>
    <HomeTools greeting={greeting} date={now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
      focus={focus} update={update} motion={motion} saved={saved} voice={startVoice} recipient={names[persona]}
      drafts={drafts} edit={edit} open={key => {
        if (key === 'memory') navigate('Memory')
        else { choose(key); navigate('Chat') }
      }} />
    <View style={s.lists}>
    <ToolBar open={openTools} />
    {failed && <Notice text="Couldn’t refresh everything. Pull down to try again." />}
    <View style={s.section}>
      <Text accessibilityRole="header" style={s.sectionTitle}>Conversations</Text>
      <View style={s.panel}>
        {latest.map((p, i) => {
          const message = recent[p]
          return <Pressable key={p} accessibilityRole="button" accessibilityLabel={'Open ' + names[p]}
            onPress={() => { choose(p); navigate('Chat') }}
            style={({ pressed }) => [s.entry, i > 0 && s.divider, pressed && { backgroundColor: c.accentSoft }]}>
            {p === 'companion' ? <Image source={require('../../assets/companion-v2.png')} style={s.avatar} /> :
              <View style={[s.avatar, { backgroundColor: c.accentSoft }]}><Feather name="briefcase" size={20} color={c.accent} /></View>}
            <View style={s.details}>
              <View style={s.between}>
                <Text style={s.entryTitle}>{names[p]}</Text>
                {message && <Text style={s.dateLabel}>{new Date(message.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}</Text>}
              </View>
              <Text numberOfLines={1} style={s.preview}>{preview(showPreviews, drafts[p], message?.text,
                p === 'coach' ? 'Plan your next career move' : 'Talk about your day')}</Text>
            </View>
            <Feather name="chevron-right" size={17} color={c.muted} />
          </Pressable>
        })}
      </View>
    </View>
    <HabitCard api={api} revision={revision} motion={motion} showTitles={showPreviews} open={() => navigate('Progress')} />
    <MoodCard api={api} revision={revision} open={() => navigate('Mood')} />
    {goals && <View>
      <View style={s.between}>
        <Text accessibilityRole="header" style={s.sectionTitle}>Goals</Text>
        <Link label={goals.length ? 'See all (' + goals.length + ')' : 'Add a goal'} onPress={() => navigate('Goals')} />
      </View>
      {goals.slice(0, 1).map(goal => <Pressable key={goal.id} accessibilityRole="button" accessibilityLabel="Open goal"
        onPress={() => openGoal(goal)} style={({ pressed }) => [s.card, pressed && { opacity: .7 }]}>
        <Text numberOfLines={1} style={s.entryTitle}>{showPreviews ? goal.title : 'Goal'}</Text>
        <GoalProgress goal={goal} />
      </Pressable>)}
    </View>}
    <View style={s.section}>
      <Text accessibilityRole="header" style={s.sectionTitle}>Memory</Text>
      <Pressable accessibilityRole="button" onPress={() => navigate('Memory')}
        style={({ pressed }) => [s.panel, s.entry, pressed && { opacity: .7 }]}>
        <View style={[s.avatar, { backgroundColor: c.accentSoft }]}><Feather name="bookmark" size={20} color={c.accent} /></View>
        <View style={s.details}>
          <Text style={s.entryTitle}>{showPreviews && drafts.memory ? 'Continue note' : notes?.length ? notes.length + (notes.length === 1 ? ' saved note' : ' saved notes') : 'Saved notes'}</Text>
          <Text numberOfLines={1} style={s.preview}>{preview(showPreviews, drafts.memory, notes?.[0]?.text, 'Keep details for later')}</Text>
        </View>
        <Feather name="chevron-right" size={17} color={c.muted} />
      </Pressable>
    </View>
    </View>
  </ScrollView>
}

export function Workspace(props: Props) {
  const [start, setStart] = useState<ChatStart>({})
  // The keyed conversation takes ownership at mount. Never carry a note to another chat.
  useEffect(() => { if (props.tab === 'Chat') setStart({}) }, [props.tab])
  const [tool, setTool] = useState<Tool>()
  const [goalId, setGoalId] = useState<string>()
  useEffect(() => { if (props.tab === 'Goals') setGoalId(undefined) }, [props.tab])
  const { tab, choose, navigate, persona } = props
  if (tab === 'Tools') return <Tools journal={props.journal} api={props.api} initial={tool} back={() => navigate('Home')}
    goal={id => { setGoalId(id); navigate('Goals') }}
    draft={(key,text) => {
      const open = () => {
        if (key === 'memory') navigate('Memory')
        else { choose(key); navigate('Chat') }
      }
      const apply = () => { props.edit({ key,text }); open() }
      if (!props.drafts[key] || props.drafts[key] === text) return apply()
      Alert.alert('Replace your draft?', 'You have unsaved text here.', [
        { text:'Cancel',style:'cancel' }, { text:'Keep draft',onPress:open },
        { text:'Replace',style:'destructive',onPress:apply },
      ])
    }}
    start={minutes => {
      const startTimer = () => { props.update(toggleFocus(freshFocus(minutes),Date.now())); navigate('Home') }
      const left = timeLeft(props.focus,Date.now())
      if (props.saved.state === 'failed' || props.saved.state === 'saving') {
        Alert.alert('Check your last session', 'Return to Home to check whether it was saved first.')
        return
      }
      if (left && (props.focus.deadline !== null || left < props.focus.duration)) {
        Alert.alert('Restart focus timer?', 'Your current session will be lost.', [
          { text:'Cancel',style:'cancel' }, { text:'Restart',style:'destructive',onPress:startTimer },
        ])
      } else startTimer()
    }} />
  if (tab === 'Mood') return <Mood api={props.api} back={() => navigate('Home')} />
  if (tab === 'Progress') return <Progress api={props.api} motion={props.motion} back={() => navigate('Home')} />
  if (tab === 'Goals') return <Goals api={props.api} openId={goalId}
    ask={goal => { setStart({ goal }); choose('coach'); navigate('Chat') }} />
  if (tab === 'Memory') return <NoteList api={props.api} drafts={props.drafts} edit={props.edit}
    attach={(recipient, note) => { setStart({ note }); choose(recipient); navigate('Chat') }} />
  if (tab === 'Chat') return <>
    {!props.typing && <View style={s.tabs}>{personas.map(p => <Pressable key={p} accessibilityRole="tab"
      accessibilityState={{ selected: p === persona }} onPress={() => choose(p)}
      style={[s.tab, p === persona && s.selected]}>
      <Text style={[s.bold, { color: p === persona ? c.ink : c.muted }]}>{names[p]}</Text>
    </Pressable>)}</View>}
    <Conversation key={persona} {...props} start={start} />
  </>
  return <Home {...props} openTools={item => {setTool(item); navigate('Tools')}} openGoal={goal => { setGoalId(goal.id); navigate('Goals') }} startVoice={() => { setStart({ voice: true }); navigate('Chat') }} />
}

const s = { ...ui, ...StyleSheet.create({
  receipt: { ...ui.row, gap: 8, padding: 8, borderRadius: 12, backgroundColor: c.surface },
  tools: { flexDirection: 'row', alignSelf: 'flex-end', marginRight: -8 },
  messageAction: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  latest: { alignSelf: 'center', flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: c.accentSoft,
    borderRadius: 22, paddingHorizontal: 16, minHeight: 44 },
  search: { backgroundColor: c.sunken, paddingHorizontal: 16, borderRadius: 14 },
  composer: { padding: 4, paddingLeft: 15, backgroundColor: c.surface, flexDirection: 'row',
    borderRadius: 26, borderWidth: 1, borderColor: c.border, alignItems: 'center' },
  message: { flex: 1, fontSize: type.body, minHeight: 46, maxHeight: 100, color: c.ink, paddingVertical: 8 },
  control: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  dateLabel: { fontSize: type.caption, color: c.muted },
  home: { paddingBottom: 32, gap: 24 },
  lists: { paddingHorizontal: 16, gap: 24 },
  section: { gap: 8 },
  sectionTitle: { fontSize: type.body, letterSpacing: -.25, fontWeight: '700', color: c.ink },
  panel: { borderRadius: 24, overflow: 'hidden', backgroundColor: c.surface },
  entry: { flexDirection: 'row', paddingVertical: 16, paddingHorizontal: 16, gap: 12, alignItems: 'center' },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border },
  avatar: { width: 44, height: 44, borderRadius: 15, justifyContent: 'center', alignItems: 'center' },
  details: { flex: 1, gap: 4 },
  entryTitle: { flexShrink: 1, fontSize: type.body, color: c.ink, fontWeight: '600', letterSpacing: -.25 },
  preview: { fontSize: type.caption, color: c.muted },
  small: { fontSize: type.caption, color: c.muted },
  prompt: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, minHeight: 48, backgroundColor: c.accentSoft, borderRadius: 14 },
  input: { color: c.ink, backgroundColor: c.surface, minHeight: 50, maxHeight: 100,
    borderWidth: 1, borderColor: c.border, padding: 12, borderRadius: 14, fontSize: type.body },
  tabs: { marginTop: 8, marginHorizontal: 16, backgroundColor: c.sunken, flexDirection: 'row', borderRadius: 16, padding: 4 },
  tab: { flex: 1, minHeight: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  selected: { backgroundColor: c.surface },
  chat: { flex: 1, paddingHorizontal: 16, gap: 8, paddingBottom: 8 },
  thread: { gap: 8, paddingVertical: 16 },
  bubble: { maxWidth: '92%', borderRadius: 18, gap: 4, paddingHorizontal: 12, paddingTop: 8 },
  mine: { alignSelf: 'flex-end', backgroundColor: c.accentSoft, borderBottomRightRadius: 4 },
  theirs: { alignSelf: 'flex-start', backgroundColor: c.surface, borderBottomLeftRadius: 4 },
}) }
