import React, { useEffect, useState } from 'react'
import { SectionCover } from '../components/SectionCover'
import { Icon3D, Rise, Tilt } from '../components/Motion'
import type { Object3D } from '../theme/icons3d'
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { Text, TextInput } from '../components/Text'
import Feather from '@expo/vector-icons/Feather'
import { Action } from '../components/Action'
import { confirm, Header, Link, Notice, ui, useTask } from '../components/ui'
import { useBack } from '../hooks/useBack'
import type { createApi } from '../services/api'
import { dayDate, dayName, faces, localDay, recentDays, shiftDay } from '../services/moods'
import type { Mood as Entry, MoodSummary } from '../types/contract'
import { colors as c, type } from '../theme/tokens'

type Api = ReturnType<typeof createApi>
const face3d = (mood: number) => `mood${mood}` as Object3D
const colorsByMood = ['#D9808C', '#E8AE7C', '#A9B3C9', '#7FC8BB', '#4EA999']

export function Faces({ value, onChange, disabled }: { value?: number; onChange: (mood: number) => void; disabled?: boolean }) {
  return <View accessibilityRole="radiogroup" accessibilityLabel="Mood" style={s.faces}>
    {faces.map(face => <Tilt max={16} rest={disabled ? .5 : 1} key={face.mood} accessibilityRole="radio" accessibilityLabel={face.label}
      accessibilityState={{ checked: value === face.mood, disabled }} disabled={disabled} onPress={() => onChange(face.mood)}
      style={[s.face, value === face.mood && s.chosen]}>
      <Icon3D name={face3d(face.mood)} size={44} float={value === face.mood} />
      <Text style={[s.faceText, value === face.mood && { color: c.accent, fontWeight: '700' }]}>{face.label}</Text>
    </Tilt>)}
  </View>
}

/** The helpline text for a note that sounds like a crisis. It stays until the user closes it. */
function Support({ text, close }: { text: string; close: () => void }) {
  const [failed, setFailed] = useState(false)
  const call = (number: string) => {
    setFailed(false)
    void Linking.openURL('tel:' + number).catch(() => setFailed(true))
  }
  return <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={[ui.card, { borderColor: c.danger, borderWidth: 2 }]}>
    <Text selectable style={ui.text}>{text}</Text>
    <Action label="Call Tele-MANAS 14416" onPress={() => call('14416')} />
    <Action danger label="Emergency 112" onPress={() => call('112')} />
    {failed && <Notice text="Couldn’t open the phone app. Please dial the number yourself." />}
    <Link label="Close" onPress={close} />
  </View>
}

/** Today's check-in on Home. One tap saves; the full screen adds a note. */
export function MoodCard({ api, open, revision }: { api: Api; open: () => void; revision: number }) {
  const [entry, setEntry] = useState<Entry | null>()
  const [support, setSupport] = useState('')
  const { busy, error, run } = useTask()
  const today = localDay()
  // After midnight the loaded entry belongs to yesterday.
  const current = entry?.day === today ? entry : null
  useEffect(() => {
    let active = true
    void run(async () => {
      const { items } = await api.moods(localDay(), localDay())
      if (active) setEntry(items[0] ?? null)
    })
    return () => { active = false }
  }, [api, revision])
  return <Rise index={4} style={[ui.card, { paddingVertical: 8, gap: 4 }]}>
    <View style={ui.between}>
      <View style={[ui.row, { gap: 12, flexShrink: 1 }]}>
        <Icon3D name="mood" />
        <Text style={[s.cardTitle, { flexShrink: 1 }]}>{current ? 'Today’s mood' : 'How are you feeling?'}</Text>
      </View>
      <Link label={current ? 'Note & history' : 'History'} onPress={open} />
    </View>
    <Faces value={current?.mood} disabled={busy || entry === undefined} onChange={mood =>
      run(async () => {
        // The kept note can still call for the helpline.
        const result = await api.saveMood(localDay(), mood, current?.note ?? '')
        setSupport(result.support ?? '')
        setEntry(result.entry)
      })} />
    {!!support && <Support text={support} close={() => setSupport('')} />}
    {!!error && <Notice text="Couldn’t load or save your check-in. Pull down to try again." />}
  </Rise>
}

export function Mood({ api, back }: { api: Api; back: () => void }) {
  const today = localDay()
  const [day, setDay] = useState(today)
  const [moods, setMoods] = useState<Entry[]>()
  const [summary, setSummary] = useState<MoodSummary>()
  const [mood, setMood] = useState<number>()
  const [note, setNote] = useState('')
  const [support, setSupport] = useState('')
  const [saved, setSaved] = useState(false)
  const { busy, error, run } = useTask()

  function show(items: Entry[], on: string) {
    const entry = items.find(item => item.day === on)
    setDay(on)
    setMood(entry?.mood)
    setNote(entry?.note ?? '')
  }
  async function refresh() {
    const now = localDay()
    const [list, totals] = await Promise.all([api.moods(shiftDay(now, -29), now), api.moodSummary(now)])
    setMoods(list.items)
    setSummary(totals)
    return list.items
  }
  const load = () => run(async () => { show(await refresh(), day) })
  useEffect(() => { void load() }, [api])

  const entry = moods?.find(item => item.day === day)
  const changed = mood !== entry?.mood || note.trim() !== (entry?.note ?? '')
  const length = [...note.trim()].length
  const unsaved = !!moods && changed && (!!mood || !!note.trim())
  function leave() {
    if (busy) return
    if (unsaved) confirm('Discard this change?', 'Your check-in isn’t saved yet.', back, 'Discard')
    else back()
  }
  useBack(unsaved, leave)
  function pick(on: string) {
    if (!moods || on === day) return
    const go = () => { setSaved(false); show(moods, on) }
    if (unsaved) confirm('Discard this change?', 'Your check-in for ' + dayName(day, today) + ' isn’t saved yet.', go, 'Discard')
    else go()
  }
  const strip = React.useRef<ScrollView>(null)
  const highest = Math.max(1, ...(summary?.counts30 ?? []))
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ui.page}>
    <Header title="Mood" back={leave} disabled={busy} />
    {!support && <SectionCover title="How was your day?" detail="A face is enough. A note is optional." photo="mood" />}
    {!!support && <Support text={support} close={() => setSupport('')} />}
    {moods && <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.strip}
        onContentSizeChange={(_, height) => { if (height) strip.current?.scrollToEnd({ animated: false }) }} ref={strip}>
        {recentDays(moods, today, 7).map(item => <Pressable key={item.day} accessibilityRole="button"
          accessibilityLabel={dayName(item.day, today) + ', ' + (faces.find(f => f.mood === item.entry?.mood)?.label ?? 'no check-in')}
          accessibilityState={{ selected: item.day === day }} disabled={busy} onPress={() => pick(item.day)}
          style={[s.day, item.day === day && s.chosen]}>
          <Text style={s.faceText}>{dayDate(item.day).toLocaleDateString(undefined, { weekday: 'short' })}</Text>
          <Text style={[ui.label, item.day === day && ui.bold]}>{Number(item.day.slice(-2))}</Text>
          {item.entry ? <Icon3D name={face3d(item.entry.mood)} size={26} /> : <Text style={{ fontSize: 20 }}>·</Text>}
        </Pressable>)}
      </ScrollView>
      <View style={ui.card}>
        <Text style={s.cardTitle}>{dayName(day, today)}</Text>
        <Faces value={mood} disabled={busy} onChange={value => { setSaved(false); setMood(value) }} />
        <TextInput accessibilityLabel="Mood note" multiline editable={!busy} value={note} placeholder="What happened? (optional)"
          placeholderTextColor={c.muted} onChangeText={text => { setSaved(false); setNote(text) }}
          style={[ui.input, { minHeight: 90, maxHeight: 180, textAlignVertical: 'top' }]} />
        {length > 900 && <Text style={length > 1000 ? ui.error : ui.caption}>{length} / 1000</Text>}
        <Text style={ui.caption}>Saved in your account. It is never sent to the AI.</Text>
        <Action label="Save check-in" loading={busy} disabled={!mood || !changed || length > 1000} onPress={() => run(async () => {
          const result = await api.saveMood(day, mood!, note.trim())
          // Show the helpline before anything else can fail.
          setSupport(result.support ?? '')
          show([result.entry], day)
          setMoods([result.entry, ...moods.filter(item => item.day !== day)].sort((a, b) => b.day.localeCompare(a.day)))
          setSaved(true)
          await refresh()
        })} />
        {saved && !changed && <Text accessibilityLiveRegion="polite" style={ui.caption}>Saved.</Text>}
        {entry && <Link danger label="Delete check-in" disabled={busy} onPress={() =>
          confirm('Delete this check-in?', 'The mood and note for this day will be removed.', () => run(async () => {
            await api.deleteMood(day)
            setSaved(false)
            show([], day)
            setMoods(moods.filter(item => item.day !== day))
            await refresh()
          }))} />}
      </View>
    </>}
    <Notice text={error} />
    {!moods && (busy ? <ActivityIndicator color={c.accent} /> : <Link label="Reload" onPress={load} />)}
    {summary && summary.total > 0 && <View style={ui.card}>
      <View style={s.stats}>
        {[[summary.streak + (summary.streak === 1 ? ' day' : ' days'), 'Streak'], [summary.average7 ?? '–', '7-day average'],
          [summary.average30 ?? '–', '30-day average']].map(([value, label]) => <View key={label} style={{ flexGrow: 1, flexBasis: 84, gap: 2 }}>
          <Text style={ui.heading}>{value}</Text><Text style={ui.caption}>{label}</Text>
        </View>)}
      </View>
      <Text style={ui.label}>Last 30 days</Text>
      {faces.map((face, i) => <View key={face.mood} accessible accessibilityLabel={face.label + ', ' + summary.counts30[i]} style={ui.row}>
        <Text style={[ui.caption, { width: '32%' }]}>{face.label}</Text>
        <View style={[ui.track, { flex: 1, height: 10, borderRadius: 5 }]}>
          <View style={{ height: 10, borderRadius: 5, width: `${summary.counts30[i] / highest * 100}%`, backgroundColor: colorsByMood[i] }} />
        </View>
        <Text style={[ui.caption, { minWidth: 24, fontWeight: '700', color: c.ink, textAlign: 'right' }]}>{summary.counts30[i]}</Text>
      </View>)}
    </View>}
    {moods?.filter(item => item.note).map(item => <View key={item.day} style={ui.card}>
      <View style={ui.row}>
        <Icon3D name={face3d(item.mood)} size={32} />
        <Text style={ui.label}>{dayName(item.day, today)}</Text>
      </View>
      <Text selectable style={ui.text}>{item.note}</Text>
    </View>)}
    {moods && !moods.length && <Text style={ui.body}>No check-ins in the last 30 days. Pick a face to start.</Text>}
  </ScrollView>
}

const s = StyleSheet.create({
  cardTitle: { fontSize: type.body, letterSpacing: -.2, fontWeight: '700', color: c.ink },
  faces: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  face: { flexGrow: 1, flexBasis: 44, alignItems: 'center', paddingVertical: 8, gap: 4, borderRadius: 14, borderWidth: 1, borderColor: 'transparent' },
  chosen: { backgroundColor: c.accentSoft, borderColor: c.accent },
  faceText: { textAlign: 'center', fontSize: type.caption, color: c.muted },
  strip: { flexGrow: 1, gap: 2 },
  day: { flexGrow: 1, minWidth: 44, paddingHorizontal: 4, alignItems: 'center', gap: 4, minHeight: 58, paddingVertical: 8, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
})
