import { SectionCover } from '../components/SectionCover'
import { Icon3D, Rise, Tilt } from '../components/Motion'
import React, { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { Text, TextInput } from '../components/Text'
import Feather from '@expo/vector-icons/Feather'
import { GoalDate } from '../components/GoalDate'
import { Action } from '../components/Action'
import { Chips, confirm, Header, Link, Notice, ui, useTask } from '../components/ui'
import { useBack } from '../hooks/useBack'
import type { createApi } from '../services/api'
import { dueLabel, goalError, progress, stepLines } from '../services/goals'
import { localDay, shiftDay } from '../services/moods'
import type { Goal, GoalStatus } from '../types/contract'
import { colors as c, type } from '../theme/tokens'

type Api = ReturnType<typeof createApi>
const statuses = [{ value: 'active', label: 'Active' }, { value: 'done', label: 'Done' }, { value: 'archived', label: 'Archived' }] as const
const dates = [['1 week', 7], ['1 month', 30], ['3 months', 90]] as const

export function GoalProgress({ goal }: { goal: Goal }) {
  const percent = progress(goal)
  const due = dueLabel(goal, localDay())
  const done = goal.steps.filter(step => step.done).length
  return <View style={{ gap: 8 }}>
    <View style={ui.between}>
      <Text style={ui.caption}>{goal.steps.length ? done + ' of ' + goal.steps.length + ' steps' : 'No steps yet'}</Text>
      <Text style={ui.bold}>{percent}%</Text>
    </View>
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Goal progress" accessibilityValue={{ min: 0, max: 100, now: percent }} style={ui.track}>
      <View style={{ height: 8, borderRadius: 4, width: `${percent}%`, backgroundColor: c.accent }} />
    </View>
    {!!due && <View style={ui.row}>
      <Feather name="calendar" size={14} color={due.includes('late') ? c.danger : c.muted} />
      <Text style={[ui.caption, due.includes('late') && { color: c.danger }]}>{due}</Text>
    </View>}
  </View>
}

function GoalForm({ api, goal, close, save }: { api: Api; goal?: Goal; close: () => void; save: (goal: Goal) => void }) {
  const [title, setTitle] = useState(goal?.title ?? '')
  const [details, setDetails] = useState(goal?.details ?? '')
  const [date, setDate] = useState(goal?.targetDate ?? '')
  const [steps, setSteps] = useState('')
  const { busy, error, run, setError } = useTask('You already have 100 goals. Delete an old one first.')
  const changed = title !== (goal?.title ?? '') || details !== (goal?.details ?? '') || date !== (goal?.targetDate ?? '') || !!steps
  function leave() {
    if (busy) return
    if (changed) confirm('Discard changes?', 'This goal isn’t saved yet.', close, 'Discard')
    else close()
  }
  useBack(true, leave)
  function submit() {
    const issue = goalError(title, details, date, steps)
    if (issue) return setError(issue)
    const input = { title: title.trim(), details: details.trim(), targetDate: date.trim() || null }
    void run(async () => {
      save(goal ? await api.changeGoal(goal.id, input) : await api.addGoal({ ...input, steps: stepLines(steps) }))
    })
  }
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ui.page}>
    <Header title={goal ? 'Edit goal' : 'New goal'} back={leave} disabled={busy} />
    <View style={ui.card}>
      <Text style={ui.label}>What do you want to achieve?</Text>
      <TextInput accessibilityLabel="Goal name" style={ui.input} editable={!busy} value={title} onChangeText={setTitle}
        placeholder="Get a backend developer job" placeholderTextColor={c.muted} />
      <Text style={ui.label}>Details (optional)</Text>
      <TextInput accessibilityLabel="Goal details" multiline style={[ui.input, { maxHeight: 130 }]} editable={!busy}
        value={details} onChangeText={setDetails} placeholder="Why it matters to you" placeholderTextColor={c.muted} />
      <Text style={ui.label}>Target date (optional)</Text>
      <GoalDate value={date} change={setDate} disabled={busy} />
      <View style={ui.chips}>{dates.map(([label, days]) => <Pressable key={label} accessibilityRole="button" disabled={busy}
        onPress={() => setDate(shiftDay(localDay(), days))} style={ui.chip}><Text style={ui.chipText}>{label}</Text></Pressable>)}</View>
      {!goal && <>
        <Text style={ui.label}>Steps, one on each line (optional)</Text>
        <TextInput accessibilityLabel="Goal steps" multiline style={[ui.input, { minHeight: 90, maxHeight: 180, textAlignVertical: 'top' }]}
          editable={!busy} value={steps} onChangeText={setSteps} placeholder={'Update resume\nApply to 5 jobs'} placeholderTextColor={c.muted} />
      </>}
      <Notice text={error} />
      <Action label={goal ? 'Save changes' : 'Create goal'} loading={busy} onPress={submit} />
    </View>
  </ScrollView>
}

function GoalPage({ api, goal, update, remove, close, ask }: {
  api: Api; goal: Goal; update: (goal: Goal) => void; remove: () => void; close: () => void; ask: (goal: Goal) => void
}) {
  const [editing, setEditing] = useState(false)
  const [words, setWords] = useState('')
  const { busy, error, run } = useTask('A goal can have up to 20 steps.')
  useBack(!editing, () => { if (!busy) close() })
  if (editing) return <GoalForm api={api} goal={goal} close={() => setEditing(false)}
    save={saved => { update(saved); setEditing(false) }} />
  const setStatus = (status: GoalStatus) => run(async () => update(await api.changeGoal(goal.id, { status })))
  const length = [...words.trim()].length
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ui.page}>
    <Header title="Goal" back={close} disabled={busy} />
    <View style={ui.card}>
      <Text selectable style={ui.heading}>{goal.title}</Text>
      {!!goal.details && <Text selectable style={ui.body}>{goal.details}</Text>}
      <GoalProgress goal={goal} />
      <View style={ui.between}>
        <Link label="Edit" disabled={busy} onPress={() => setEditing(true)} />
        {goal.status === 'active'
          ? <Link label="Archive" disabled={busy} onPress={() => setStatus('archived')} />
          : <Link label="Make active" disabled={busy} onPress={() => setStatus('active')} />}
        <Link danger label="Delete" disabled={busy} onPress={() => confirm('Delete this goal?', 'Its steps will be removed too. Chat messages stay.',
          () => run(async () => { await api.deleteGoal(goal.id); remove() }))} />
      </View>
    </View>
    <Notice text={error} />
    <View style={ui.card}>
      <Text style={ui.label}>Steps</Text>
      {goal.steps.map(step => <View key={step.id} style={ui.row}>
        <Pressable accessibilityRole="checkbox" accessibilityLabel={step.text} accessibilityState={{ checked: step.done, disabled: busy }}
          disabled={busy} onPress={() => run(async () => update(await api.changeStep(goal.id, step.id, { done: !step.done })))}
          style={[ui.row, { flex: 1, minHeight: 46 }]}>
          <Feather name={step.done ? 'check-circle' : 'circle'} size={22} color={step.done ? c.done : c.muted} />
          <Text style={[ui.text, { flex: 1 }, step.done && { color: c.doneInk, textDecorationLine: 'line-through' }]}>{step.text}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={'Remove step ' + step.text} disabled={busy}
          onPress={() => confirm('Remove this step?', step.text, () => run(async () => update(await api.deleteStep(goal.id, step.id))), 'Remove')}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="x" size={18} color={c.muted} />
        </Pressable>
      </View>)}
      {goal.steps.length < 20 && <View style={ui.row}>
        <TextInput accessibilityLabel="New step" style={[ui.input, { flex: 1 }]} editable={!busy} value={words} onChangeText={setWords}
          placeholder="Add a step" placeholderTextColor={c.muted} />
        <Link label="Add" disabled={busy || !length || length > 200} onPress={() => run(async () => {
          update(await api.addStep(goal.id, words.trim()))
          setWords('')
        })} />
      </View>}
      {length > 200 && <Text style={ui.error}>{length} / 200</Text>}
    </View>
    {busy && <ActivityIndicator color={c.accent} />}
    {goal.status === 'active' && <>
      <Action label="Mark goal as done" disabled={busy} onPress={() => setStatus('done')} />
      <Action secondary label="Ask Career Coach about this" disabled={busy} onPress={() => ask(goal)} />
      <Text style={ui.caption}>The goal and its steps are shared with the AI only when you send that message.</Text>
    </>}
  </ScrollView>
}

export function Goals({ api, ask, openId }: { api: Api; ask: (goal: Goal) => void; openId?: string }) {
  const [goals, setGoals] = useState<Goal[]>()
  const [status, setStatus] = useState<GoalStatus>('active')
  const [open, setOpen] = useState(openId)
  const [creating, setCreating] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const { busy, error, run } = useTask()
  const load = () => run(async () => { setGoals((await api.goals()).items) })
  useEffect(() => { void load() }, [api])
  const goal = goals?.find(item => item.id === open)
  const update = (saved: Goal) => setGoals(list => list?.map(item => item.id === saved.id ? saved : item))
  if (creating) return <GoalForm api={api} close={() => setCreating(false)} save={saved => {
    setGoals([saved, ...goals ?? []])
    setStatus('active')
    setCreating(false)
    setOpen(saved.id)
  }} />
  if (goal) return <GoalPage key={goal.id} api={api} goal={goal} update={update} close={() => setOpen(undefined)} ask={ask}
    remove={() => { setOpen(undefined); setGoals(goals?.filter(item => item.id !== goal.id)) }} />
  const shown = goals?.filter(item => item.status === status)
  return <ScrollView contentContainerStyle={ui.page} refreshControl={<RefreshControl refreshing={refreshing} colors={[c.accent]}
    enabled={!busy} onRefresh={() => { setRefreshing(true); void load().finally(() => setRefreshing(false)) }} />}>
    <SectionCover title="Goals" photo="goals" detail={goals && goals.length
      ? goals.filter(item => item.status === 'active').length + ' active · ' + goals.filter(item => item.status === 'done').length + ' completed'
      : undefined} />
    <Action label="New goal" disabled={!goals} onPress={() => setCreating(true)} />
    <Chips label="Goal status" options={statuses} value={status} onChange={setStatus} />
    <Notice text={error} />
    {!!error && <Link label="Reload goals" disabled={busy} onPress={load} />}
    {!goals && busy && <ActivityIndicator color={c.accent} />}
    {shown && !shown.length && <View style={[ui.card, { alignItems: 'center', paddingVertical: 32 }]}>
      <Icon3D name={status === 'active' ? 'kits' : status === 'done' ? 'favorites' : 'library'} size={104} float />
      <Text style={ui.label}>{status === 'active' ? 'No active goals' : status === 'done' ? 'No completed goals' : 'No archived goals'}</Text>
      <Text style={[ui.body, { textAlign: 'center' }]}>{status === 'active' ? 'Pick one thing to work on and split it into small steps.'
      : status === 'done' ? 'Finished goals appear here.' : 'Archived goals appear here.'}</Text>
    </View>}
    {shown?.map((item, i) => <Rise key={item.id} index={i}><Tilt max={5} accessibilityRole="button" accessibilityLabel={'Open goal ' + item.title}
      onPress={() => setOpen(item.id)} style={ui.card}>
      <View style={ui.row}>
        <Text numberOfLines={2} style={{ flex: 1, fontSize: type.body, fontWeight: '600', color: c.ink }}>{item.title}</Text>
        <Feather name="chevron-right" size={18} color={c.muted} />
      </View>
      <GoalProgress goal={item} />
    </Tilt></Rise>)}
  </ScrollView>
}
