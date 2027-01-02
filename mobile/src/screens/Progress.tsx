import React, { useEffect, useRef, useState } from 'react'
import { photos } from '../theme/photos'
import { Icon3D, Rise } from '../components/Motion'
import { ActivityIndicator, Animated, ImageBackground, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { Text, TextInput } from '../components/Text'
import Feather from '@expo/vector-icons/Feather'
import { ActivityWeek } from '../components/ActivityWeek'
import { Action } from '../components/Action'
import { Chips, confirm, Header, Link, Menu, Notice, ui, useTask } from '../components/ui'
import { useBack } from '../hooks/useBack'
import { ApiError, type createApi } from '../services/api'
import { days, doneToday, habitError, headline, icons, picture, reviewRows, starters } from '../services/habits'
import { localDay } from '../services/moods'
import type { FocusSummary, Habit, HabitInput, Review } from '../types/contract'
import { colors as c, type } from '../theme/tokens'

type Api = ReturnType<typeof createApi>
const LIMIT = 'You can keep up to 30 habits. Delete one to add another.'

function useHabits(api: Api, revision = 0) {
  const [loaded, setLoaded] = useState<{ day: string; items: Habit[] }>()
  // A server older than contract 0.6 has no habits.
  const [missing, setMissing] = useState(false)
  const task = useTask(LIMIT)
  async function refresh() {
    const day = localDay()
    try { setLoaded({ day, items: (await api.habits(day)).items }) }
    catch (e) {
      if (!(e instanceof ApiError && e.status === 404)) throw e
      setMissing(true)
    }
  }
  useEffect(() => { void task.run(refresh) }, [api, revision])
  return {
    ...task, missing, day: loaded?.day, items: loaded?.items, reload: () => task.run(refresh),
    toggle: (habit: Habit) => task.run(async () => {
      // After midnight the ticks on screen belong to yesterday, so only load the new day.
      const day = localDay()
      if (loaded?.day === day) await api.markHabit(habit.id, day, !doneToday(habit))
      await refresh()
    }),
    change: (action: () => Promise<unknown>) => task.run(async () => { await action(); await refresh() }),
  }
}

/** The tick springs when a habit gets done. */
function Tick({ habit, title, busy, motion, toggle }: {
  habit: Habit; title: string; busy: boolean; motion: boolean; toggle: () => void
}) {
  const done = doneToday(habit)
  const scale = useRef(new Animated.Value(1)).current
  const before = useRef(done)
  useEffect(() => {
    const finished = done && !before.current
    before.current = done
    if (!finished || !motion) return
    scale.setValue(.6)
    const spring = Animated.spring(scale, { toValue: 1, friction: 3, tension: 140, useNativeDriver: true })
    spring.start()
    return () => { spring.stop(); scale.setValue(1) }
  }, [done, motion, scale])
  return <Pressable accessibilityRole="checkbox" accessibilityLabel={title} accessibilityState={{ checked: done, disabled: busy }}
    disabled={busy} onPress={toggle} style={s.tickArea}>
    <Animated.View style={[s.tick, done && s.ticked, { transform: [{ scale }] }]}>
      {done && <Feather name="check" size={19} color={c.white} />}
    </Animated.View>
  </Pressable>
}

/** Fills smoothly as habits get done. */
function Bar({ done, total, motion }: { done: number; total: number; motion: boolean }) {
  const part = total ? done / total : 0
  const value = useRef(new Animated.Value(part)).current
  useEffect(() => {
    if (!motion) { value.setValue(part); return }
    const fill = Animated.timing(value, { toValue: part, duration: 350, useNativeDriver: false })
    fill.start()
    return () => fill.stop()
  }, [part, motion, value])
  return <View style={ui.track} accessible accessibilityRole="progressbar" accessibilityLabel="Habits done today"
    accessibilityValue={{ min: 0, max: total, now: done, text: done + ' of ' + total }}>
    <Animated.View style={{ height: 8, borderRadius: 4, backgroundColor: done === total ? c.done : c.accent,
      width: value.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
  </View>
}

/** Today's habits on Home. */
export function HabitCard({ api, open, revision, motion, showTitles }: {
  api: Api; open: () => void; revision: number; motion: boolean; showTitles: boolean
}) {
  const { items, missing, busy, error, toggle, reload } = useHabits(api, revision)
  if (missing) return null
  const done = items?.filter(doneToday).length ?? 0
  const all = !!items?.length && done === items.length
  return <Rise index={3} style={[ui.card, { paddingVertical: 12, paddingHorizontal: 16, gap: 8 }]}>
    <View style={ui.between}>
      <View style={[ui.row, { gap: 12, flexShrink: 1 }]}>
        <Icon3D name="habits" />
        <Text style={[s.title, { flexShrink: 1 }]}>{all ? 'All habits done' : 'Today’s habits'}</Text>
      </View>
      {!!items?.length && <View style={[s.badge, all && { backgroundColor: c.doneSoft }]}>
        <Text style={[s.count, all && { color: c.doneInk }]}>{done} / {items.length} done</Text>
      </View>}
    </View>
    {!!items?.length && <Bar done={done} total={items.length} motion={motion} />}
    {items?.slice(0, 4).map(habit => <View key={habit.id} style={[s.row, s.habitRow]}>
      <View style={s.iconTile}>{showTitles ? <Text style={s.picture}>{picture(habit.icon)}</Text>
        : <Feather name="lock" size={16} color={c.muted} />}</View>
      <Text numberOfLines={1} style={[ui.label, { flex: 1 }]}>{showTitles ? habit.title : 'Habit'}</Text>
      {habit.streak > 1 && <Text accessibilityLabel={days(habit.streak) + ' in a row'} style={ui.caption}>🔥 {habit.streak}</Text>}
      <Tick habit={habit} title={showTitles ? habit.title : 'Habit'} busy={busy} motion={motion} toggle={() => toggle(habit)} />
    </View>)}
    {items && !items.length && <Text style={[ui.caption, { paddingBottom: 8 }]}>Pick one small thing to do every day.</Text>}
    {items && <Pressable accessibilityRole="button" onPress={open}
      style={({ pressed }) => [s.row, { justifyContent: 'center', opacity: pressed ? .6 : 1 }]}>
      <Feather name={items.length ? 'bar-chart-2' : 'plus'} size={18} color={c.accent} />
      <Text style={[ui.bold, { flexShrink: 1 }]}>{items.length > 4 ? 'All habits (' + items.length + ') & progress' : items.length ? 'View weekly progress' : 'Start a habit'}</Text>
    </Pressable>}
    {!!error && <View style={ui.between}><Notice text={error} /><Link label="Reload" onPress={reload} /></View>}
  </Rise>
}

function HabitForm({ habit, busy, save, close }: {
  habit?: Habit; busy: boolean; save: (input: HabitInput) => void; close: () => void
}) {
  const [title, setTitle] = useState(habit?.title ?? '')
  const [icon, setIcon] = useState<HabitInput['icon']>(habit?.icon ?? 'star')
  const problem = habitError(title)
  return <View style={ui.card}>
    <Text style={s.title}>{habit ? 'Edit habit' : 'New habit'}</Text>
    <TextInput accessibilityLabel="Habit" autoFocus={!habit} editable={!busy} value={title} onChangeText={setTitle}
      placeholder="For example, walk 20 minutes" placeholderTextColor={c.muted} style={ui.input} />
    {!!title && !!problem && <Text style={ui.error}>{problem}</Text>}
    <Chips scrollable label="Picture" disabled={busy} value={icon} onChange={setIcon}
      options={icons.map(item => ({ value: item.value, label: item.icon + ' ' + item.label }))} />
    <Action label="Save habit" loading={busy} disabled={!!problem} onPress={() => save({ title: title.trim(), icon })} />
    <Link label="Cancel" disabled={busy} onPress={close} />
  </View>
}

export function Progress({ api, back, motion }: { api: Api; back: () => void; motion: boolean }) {
  const { items, day, missing, busy, error, reload, toggle, change } = useHabits(api)
  const [review, setReview] = useState<Review>()
  const [focus, setFocus] = useState<FocusSummary>()
  const [failed, setFailed] = useState(false)
  const [form, setForm] = useState<{ habit?: Habit }>()
  const [menu, setMenu] = useState<Habit>()
  useBack(!!form, () => { if (!busy) setForm(undefined) })
  // Ticks and new habits change the review, so it follows the list.
  useEffect(() => {
    let active = true
    if (!items || !day) return
    const today = day
    setFailed(false)
    void Promise.all([api.review(today, -new Date().getTimezoneOffset()), api.focusSummary(today)]).then(([week, total]) => {
      if (active) { setReview(week); setFocus(total) }
    }).catch(() => { if (active) { setReview(undefined); setFocus(undefined); setFailed(true) } })
    return () => { active = false }
  }, [api, items, day])

  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ui.page}>
    <Header title="Your progress" back={back} disabled={busy} />
    {missing && <Text style={ui.body}>This server does not support habits yet.</Text>}
    {review && review.to === day && <ImageBackground source={photos.habits} resizeMode="cover" accessible={false} style={s.hero}>
      <View style={s.shade}>
        <View style={{ flex: 1, gap: 8 }}>
          <Text style={s.eyebrow}>LAST 7 DAYS</Text>
          <Text style={s.heroText}>{headline(review)}</Text>
        </View>
        <Icon3D name="habits" size={96} float />
      </View>
    </ImageBackground>}
    {failed && <View style={ui.card}>
      <Notice text="Couldn’t load your week." />
      <Link label="Try again" disabled={busy} onPress={reload} />
    </View>}
    {focus && focus.day === day && items && <ActivityWeek key={day} habits={items} focus={focus} motion={motion} />}
    <Notice text={error} />
    {!items && !missing && (busy ? <ActivityIndicator color={c.accent} /> : <Link label="Reload" onPress={reload} />)}
    {items && <>
      <View style={ui.between}>
        <Text accessibilityRole="header" style={s.title}>Today’s habits</Text>
        {!form && <Link label="Add habit" disabled={busy} onPress={() => setForm({})} />}
      </View>
      {form && <HabitForm key={form.habit?.id ?? 'new'} habit={form.habit} busy={busy} close={() => setForm(undefined)}
        save={input => change(async () => {
          if (form.habit) await api.changeHabit(form.habit.id, input)
          else await api.addHabit(input)
          setForm(undefined)
        })} />}
      {!items.length && !form && <View style={ui.card}>
        <Text style={ui.text}>Start small. Tap one to add it, or write your own.</Text>
        {starters.map(starter => <Pressable key={starter.title} accessibilityRole="button" disabled={busy}
          accessibilityLabel={'Add ' + starter.title} onPress={() => change(() => api.addHabit(starter))}
          style={({ pressed }) => [s.row, s.starter, pressed && { opacity: .6 }]}>
          <Text style={s.picture}>{picture(starter.icon)}</Text>
          <Text style={[ui.label, { flex: 1 }]}>{starter.title}</Text>
          <Feather name="plus" size={19} color={c.accent} />
        </Pressable>)}
      </View>}
      {items.map(habit => <View key={habit.id} style={[ui.card, { gap: 8, padding: 12 }]}>
        <View style={s.row}>
          <Text style={s.picture}>{picture(habit.icon)}</Text>
          <Text style={[ui.label, { flex: 1 }]}>{habit.title}</Text>
          <Tick habit={habit} title={habit.title} busy={busy} motion={motion} toggle={() => toggle(habit)} />
          <Pressable accessibilityRole="button" accessibilityLabel={'Options for ' + habit.title} disabled={busy}
            onPress={() => setMenu(habit)} style={s.tickArea}><Feather name="more-vertical" size={19} color={c.muted} /></Pressable>
        </View>
        <View style={ui.between}>
          <View accessible accessibilityLabel={habit.week.filter(Boolean).length + ' of the last 7 days done'} style={{ flexDirection: 'row', gap: 8 }}>
            {habit.week.map((done, i) => <View key={i} style={[s.dot, done && { backgroundColor: c.done }]} />)}
          </View>
          <Text style={ui.caption}>{habit.streak > 1 ? '🔥 ' : ''}{days(habit.streak)} in a row · best {habit.best}</Text>
        </View>
      </View>)}
    </>}
    {review && review.to === day && <View style={ui.card}>
      <Text style={s.title}>Your week</Text>
      <View style={s.line}>
        <Text style={[ui.caption, { flex: 1 }]} /><Text style={[ui.caption, s.cell]}>Last 7 days</Text><Text style={[ui.caption, s.cell]}>7 days before</Text>
      </View>
      {reviewRows(review).map(([label, now, before]) => <View key={label} accessible style={s.line}
        accessibilityLabel={label + ', ' + now + ' in the last 7 days, ' + before + ' in the 7 days before'}>
        <Text style={[ui.label, { flex: 1 }]}>{label}</Text>
        <Text style={[ui.label, s.cell]}>{now}</Text><Text style={[ui.caption, s.cell]}>{before}</Text>
      </View>)}
      <Text style={ui.caption}>Counted from your own records. Nothing here is sent to the AI.</Text>
    </View>}
    {menu && <Menu title={menu.title} close={() => setMenu(undefined)} items={[
      { label: 'Edit habit', icon: 'edit-2', onPress: () => setForm({ habit: menu }) },
      { label: 'Delete habit', icon: 'trash-2', danger: true, onPress: () => confirm('Delete this habit?',
        'Its ' + (menu.total === 1 ? 'done day' : menu.total + ' done days') + ' will be removed too.', () => change(async () => {
          await api.deleteHabit(menu.id)
          setForm(undefined)
        })) },
    ]} />}
  </ScrollView>
}

const s = StyleSheet.create({
  title: { fontSize: type.body, letterSpacing: -.2, fontWeight: '700', color: c.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46 },
  picture: { fontSize: 22 },
  tickArea: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  tick: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: c.muted, alignItems: 'center', justifyContent: 'center' },
  ticked: { backgroundColor: c.done, borderColor: c.done },
  starter: { backgroundColor: c.accentSoft, borderRadius: 14, paddingHorizontal: 12 },
  dot: { width: 14, height: 14, borderRadius: 7, backgroundColor: c.border },
  hero: { backgroundColor: c.navy, borderRadius: 24, overflow: 'hidden' },
  shade: { backgroundColor: c.coverShade, minHeight: 132, padding: 16, gap: 16, flexDirection: 'row', alignItems: 'center' },
  heroText: { fontSize: type.heading, lineHeight: 27, fontWeight: '700', letterSpacing: -.2, color: c.white },
  eyebrow: { fontSize: type.caption, letterSpacing: 1.3, color: c.onDark, fontWeight: '700' },
  badge: { backgroundColor: c.accentSoft, paddingVertical: 4, paddingHorizontal: 8, borderRadius: 12 },
  count: { color: c.accent, fontSize: type.caption, fontWeight: '700', fontVariant: ['tabular-nums'] },
  iconTile: { backgroundColor: c.background, width: 38, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 13 },
  habitRow: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.border, paddingVertical: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.border },
  cell: { width: '27%', textAlign: 'right' },
})
