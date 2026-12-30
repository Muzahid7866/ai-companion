import React, { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Animated, ImageBackground, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { Action } from '../components/Action'
import { Chips, confirm, Header, Link, Menu, Notice, ui, useTask } from '../components/ui'
import { useBack } from '../hooks/useBack'
import { ApiError, type createApi } from '../services/api'
import { days, doneToday, duration, habitError, headline, icons, picture, reviewRows, starters } from '../services/habits'
import { dayDate, dayName, localDay, shiftDay } from '../services/moods'
import type { FocusSummary, Habit, HabitInput, Review } from '../types/contract'
import { colors as c } from '../theme/tokens'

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
    ...task, missing, items: loaded?.items, reload: () => task.run(refresh),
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
    <Animated.View style={{ height: 8, borderRadius: 4, backgroundColor: done === total ? '#23877A' : c.accent,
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
  return <View style={[ui.card, { paddingVertical: 8, paddingHorizontal: 12, gap: 6 }]}>
    <View style={ui.between}>
      <Text style={s.title}>{all ? 'All habits done 🎉' : 'Today’s habits'}</Text>
      <Link label={items?.length ? 'Your progress' : 'Start one'} onPress={open} />
    </View>
    {!!items?.length && <Bar done={done} total={items.length} motion={motion} />}
    {items?.slice(0, 4).map(habit => <View key={habit.id} style={s.row}>
      <Text style={s.picture}>{picture(habit.icon)}</Text>
      <Text numberOfLines={1} style={[ui.label, { flex: 1 }]}>{showTitles ? habit.title : 'Habit'}</Text>
      {habit.streak > 1 && <Text accessibilityLabel={days(habit.streak) + ' in a row'} style={ui.caption}>🔥 {habit.streak}</Text>}
      <Tick habit={habit} title={showTitles ? habit.title : 'Habit'} busy={busy} motion={motion} toggle={() => toggle(habit)} />
    </View>)}
    {!!items && items.length > 4 && <Link label={'See all (' + items.length + ')'} onPress={open} />}
    {items && !items.length && <Text style={[ui.caption, { paddingBottom: 8 }]}>Pick one small thing to do every day.</Text>}
    {!!error && <View style={ui.between}><Notice text={error} /><Link label="Reload" onPress={reload} /></View>}
  </View>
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

function FocusWeek({ focus, today }: { focus: FocusSummary; today: string }) {
  const highest = Math.max(1, ...focus.week)
  return <View style={ui.card}>
    <Text style={s.title}>Focus time</Text>
    <Text style={ui.caption}>{focus.totalSessions
      ? duration(focus.totalMinutes) + ' in ' + focus.totalSessions + (focus.totalSessions === 1 ? ' session' : ' sessions') +
        (focus.streak > 1 ? ' · ' + days(focus.streak) + ' in a row' : '')
      : 'Finish a focus timer on Home and it appears here.'}</Text>
    {focus.totalSessions > 0 && <View style={s.chart}>{focus.week.map((minutes, i) => {
      const day = shiftDay(today, i - 6)
      return <View key={day} accessible accessibilityLabel={dayName(day, today) + ', ' + duration(minutes)} style={s.column}>
        <Text style={s.small}>{minutes || ''}</Text>
        <View style={{ width: 22, borderRadius: 6, height: Math.max(4, minutes / highest * 72), backgroundColor: minutes ? c.accent : c.accentSoft }} />
        <Text style={s.small}>{dayDate(day).toLocaleDateString(undefined, { weekday: 'short' })}</Text>
      </View>
    })}</View>}
    {focus.totalSessions > 0 && <Text style={ui.caption}>Minutes per day, last 7 days</Text>}
  </View>
}

export function Progress({ api, back, motion }: { api: Api; back: () => void; motion: boolean }) {
  const { items, missing, busy, error, reload, toggle, change } = useHabits(api)
  const [review, setReview] = useState<Review>()
  const [focus, setFocus] = useState<FocusSummary>()
  const [failed, setFailed] = useState(false)
  const [form, setForm] = useState<{ habit?: Habit }>()
  const [menu, setMenu] = useState<Habit>()
  useBack(!!form, () => { if (!busy) setForm(undefined) })
  // Ticks and new habits change the review, so it follows the list.
  useEffect(() => {
    let active = true
    if (!items) return
    const today = localDay()
    setFailed(false)
    void Promise.all([api.review(today, -new Date().getTimezoneOffset()), api.focusSummary(today)]).then(([week, total]) => {
      if (active) { setReview(week); setFocus(total) }
    }).catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [api, items])

  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ui.page}>
    <Header title="Your progress" back={back} disabled={busy} />
    {missing && <Text style={ui.body}>This server does not support habits yet.</Text>}
    {review && <ImageBackground source={require('../../assets/twilight.png')} accessible={false} style={s.hero}>
      <View style={s.shade}>
        <Text style={s.heroText}>{headline(review)}</Text>
        <Text style={{ color: c.white, fontSize: 14 }}>Your last 7 days</Text>
      </View>
    </ImageBackground>}
    <Notice text={error} />
    {!items && !missing && (busy ? <ActivityIndicator color={c.accent} /> : <Link label="Reload" onPress={reload} />)}
    {items && <>
      <View style={ui.between}>
        <Text accessibilityRole="header" style={s.title}>Habits</Text>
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
      {items.map(habit => <View key={habit.id} style={[ui.card, { gap: 8, padding: 13 }]}>
        <View style={s.row}>
          <Text style={s.picture}>{picture(habit.icon)}</Text>
          <Text style={[ui.label, { flex: 1 }]}>{habit.title}</Text>
          <Tick habit={habit} title={habit.title} busy={busy} motion={motion} toggle={() => toggle(habit)} />
          <Pressable accessibilityRole="button" accessibilityLabel={'Options for ' + habit.title} disabled={busy}
            onPress={() => setMenu(habit)} style={s.tickArea}><Feather name="more-vertical" size={19} color={c.muted} /></Pressable>
        </View>
        <View style={ui.between}>
          <View accessible accessibilityLabel={habit.week.filter(Boolean).length + ' of the last 7 days done'} style={{ flexDirection: 'row', gap: 6 }}>
            {habit.week.map((done, i) => <View key={i} style={[s.dot, done && { backgroundColor: '#23877A' }]} />)}
          </View>
          <Text style={ui.caption}>{habit.streak > 1 ? '🔥 ' : ''}{days(habit.streak)} in a row · best {habit.best}</Text>
        </View>
      </View>)}
    </>}
    {failed && <Notice text="Couldn’t load your week. Open this screen again to retry." />}
    {focus && <FocusWeek focus={focus} today={focus.day} />}
    {review && <View style={ui.card}>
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
  title: { fontSize: 18, letterSpacing: -.4, fontWeight: '700', color: c.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46 },
  picture: { fontSize: 22 },
  tickArea: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  tick: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: c.muted, alignItems: 'center', justifyContent: 'center' },
  ticked: { backgroundColor: '#23877A', borderColor: '#23877A' },
  starter: { backgroundColor: c.accentSoft, borderRadius: 14, paddingHorizontal: 12 },
  dot: { width: 14, height: 14, borderRadius: 7, backgroundColor: c.border },
  hero: { backgroundColor: c.navy, borderRadius: 22, overflow: 'hidden' },
  shade: { minHeight: 110, padding: 18, gap: 6, justifyContent: 'flex-end', backgroundColor: 'rgba(9,18,56,.35)' },
  heroText: { fontSize: 21, lineHeight: 27, fontWeight: '700', letterSpacing: -.4, color: c.white },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  column: { flex: 1, alignItems: 'center', gap: 4 },
  small: { fontSize: 11, color: c.muted },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.border },
  cell: { width: '27%', textAlign: 'right' },
})
