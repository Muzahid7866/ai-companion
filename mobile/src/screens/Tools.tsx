import React, { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Animated, Easing, ImageBackground, Keyboard, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { Text, TextInput } from '../components/Text'
import Feather from '@expo/vector-icons/Feather'
import { Action } from '../components/Action'
import { Chips, Header, Link, Notice, raised, ui, useTask } from '../components/ui'
import { useBack } from '../hooks/useBack'
import type { createApi } from '../services/api'
import type { Goal, Persona } from '../types/contract'
import { dayDate, localDay, shiftDay } from '../services/moods'
import { dueLabel, goalError, progress } from '../services/goals'
import { breath, collect, compose, prompts, schedule, templates, timeBlocks, worksheets, type LibraryItem } from '../services/toolkit'
import { colors as c, type } from '../theme/tokens'
import { photos, type Photo } from '../theme/photos'
import { SectionCover } from '../components/SectionCover'
import { Icon3D, Rise, Tilt, useMotion } from '../components/Motion'

const tools = [
  ['Agenda', 'agenda', 'Deadlines and next steps'],
  ['Library', 'library', 'Search chats, goals and notes'],
  ['Journal', 'journal', 'Reflection and gratitude'],
  ['Focus plan', 'focus', 'Fit sessions into your day'],
  ['Breathe', 'breathe', 'A timed breathing break'],
  ['Goal kits', 'kits', 'Start with a checklist'],
  ['Prompts', 'prompts', 'English and Hinglish drafts'],
  ['Decisions', 'decisions', 'Compare reasons for and against'],
  ['Favorites', 'favorites', 'Pinned notes and starred chats'],
  ['Meetings', 'meetings', 'Decisions and action items'],
] as const satisfies readonly (readonly [string, Photo, string])[]
export type Tool = typeof tools[number][0]
type Api = ReturnType<typeof createApi>
type Open = (id: string) => void
type Draft = (key: Persona | 'memory', text: string) => void

export function ToolBar({ open }: { open: (tool?: Tool) => void }) {
  return <View style={s.stack}>
    <View style={ui.between}>
      <Text accessibilityRole="header" style={s.section}>Tools</Text>
      <Link label="View all" onPress={() => open()} />
    </View>
    <View style={s.grid}>{tools.slice(0,4).map(([name,photo],i) =>
      <Rise key={name} index={i} style={s.shortcut}><Tilt max={14} accessibilityRole="button" onPress={() => open(name)} style={s.shortcutCard}>
        <Icon3D name={photo} size={56} />
        <Text style={s.caption}>{name}</Text>
      </Tilt></Rise>)}</View>
  </View>
}

export type JournalState = [Record<string,string[]>, React.Dispatch<React.SetStateAction<Record<string,string[]>>>]

export function Tools({ api, initial, back, goal, draft, start, journal }: {
  journal: JournalState
  api: Api; initial?: Tool; back: () => void; goal: Open; draft: Draft; start: (minutes: number) => void
}) {
  const [tool, select] = useState(initial)
  const [answers, setAnswers] = journal
  const current = tools.find(([name]) => name === tool)
  const close = () => { Keyboard.dismiss(); select(undefined) }
  useBack(!!tool, close)
  return <ScrollView key={tool ?? 'all'} keyboardShouldPersistTaps="handled" contentContainerStyle={ui.page}>
    <Header title={tool ?? 'All tools'} back={tool ? close : back} />
    {current && current[0] !== 'Breathe' && <SectionCover title={current[2]} photo={current[1]} />}
    {!tool && <View style={s.grid}>{tools.map(([name,photo,description],i) =>
      <Rise key={name} index={i} style={s.tile}><Tilt max={12} accessibilityRole="button" onPress={() => select(name)} style={s.tileCard}>
        <View style={s.stage}><Icon3D name={photo} size={92} /></View>
        <View style={s.tileText}><Text style={ui.label}>{name}</Text><Text style={ui.caption}>{description}</Text></View>
      </Tilt></Rise>)}</View>}
    {tool === 'Agenda' && <Agenda api={api} open={goal} />}
    {(tool === 'Library' || tool === 'Favorites') && <Library api={api} open={goal} favorites={tool === 'Favorites'} draft={draft} />}
    {tool === 'Goal kits' && <GoalKits api={api} open={goal} />}
    {(tool === 'Journal' || tool === 'Decisions' || tool === 'Meetings') &&
      <Journal api={api} initial={tool === 'Decisions' ? 2 : tool === 'Meetings' ? 4 : 0}
        answers={answers} change={(name,value,expected) => setAnswers(prev =>
          expected && prev[name] !== expected ? prev : { ...prev, [name]:value })} />}
    {tool === 'Breathe' && <Breathe />}
    {tool === 'Prompts' && <Prompts draft={draft} />}
    {tool === 'Focus plan' && <FocusPlan start={start} />}
  </ScrollView>
}

function Agenda({ api, open }: { api: Api; open: Open }) {
  const [goals, update] = useState<Goal[]>()
  const { busy, error, run } = useTask()
  const load = () => run(async () => update((await api.goals()).items))
  useEffect(() => { void load() }, [api])
  const today = localDay()
  const groups = schedule(goals ?? [], today)
  return <>
    <View style={ui.between}><Text style={ui.label}>Next seven days</Text>
      <Link label={busy ? 'Updating…' : error ? 'Try again' : 'Refresh'} disabled={busy} onPress={load} /></View>
    <Notice text={error} />
    {!goals && busy && <ActivityIndicator accessibilityLabel="Loading goals" color={c.accent} />}
    {goals && !groups.some(g => g.items.length) && <Text style={ui.body}>No active goals. Create one from Goals or Goal kits.</Text>}
    {groups.filter(group => group.items.length).map(({name,items}) =>
      <View key={name} style={s.stack}>
        <Text style={name === 'Overdue' ? ui.error : ui.label}>{name === today ? 'Today' : /^\d/.test(name)
          ? dayDate(name).toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'}) : name}</Text>
        {items.map(g => <View style={ui.card} key={g.id}>
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => open(g.id)} style={ui.row}>
            <View style={s.expand}><Text style={ui.label}>{g.title}</Text>
              <Text style={ui.caption}>{[dueLabel(g,today),g.steps.length ? progress(g) + '% complete' : 'Open goal'].filter(Boolean).join(' · ')}</Text>
            </View><Feather name="chevron-right" size={20} color={c.accent} />
          </Pressable>
          {g.steps.map(step => <Pressable key={step.id} accessibilityRole="checkbox" disabled={busy}
            accessibilityState={{checked:step.done,disabled:busy}} style={[ui.row,s.line]}
            onPress={() => run(async () => {
              const next = await api.changeStep(g.id,step.id,{done:!step.done})
              update(previous => previous?.map(item => item.id === next.id ? next : item))
            })}>
            <Feather name={step.done ? 'check-circle' : 'circle'} size={22} color={step.done ? c.done : c.muted} />
            <Text style={[ui.text,s.expand,step.done && s.done]}>{step.text}</Text>
          </Pressable>)}
        </View>)}
      </View>)}
  </>
}

function Library({ api, open, favorites, draft }: { api: Api; open: Open; favorites: boolean; draft: Draft }) {
  const [text, edit] = useState('')
  const [items, set] = useState<LibraryItem[]>()
  const [source, filter] = useState('All')
  const [limit, more] = useState(12)
  const { busy,error,run,setError } = useTask()
  const query = text.trim()
  function search() {
    if (!favorites && !query) return
    Keyboard.dismiss()
    set(undefined); more(12); filter('All')
    void run(async () => {
      const [notes, goals, chat, coach] = await Promise.all([api.notes(),favorites ? {items:[]} : api.goals(),
        api.searchMessages('companion',query,favorites), api.searchMessages('coach',query,favorites)])
      set(collect(notes.items,goals.items,[...chat.items,...coach.items],query,favorites))
    })
  }
  useEffect(() => { if (favorites) search() }, [favorites])
  const shown = items?.filter(item => source === 'All' || item.source === source)
  return <>
    <View style={ui.card}>
      <Text style={ui.body}>{favorites ? 'Pinned notes and starred messages' : 'Find notes, goals and messages from both chats.'}</Text>
      <TextInput accessibilityLabel="Search library" placeholder="Search by keyword" placeholderTextColor={c.muted}
        style={ui.input} maxLength={80} editable={!busy} value={text} returnKeyType="search" onSubmitEditing={search}
        onChangeText={value => { edit(value); set(undefined); setError('') }} />
      <Action label={favorites && !query ? 'Show all favorites' : 'Search'} disabled={!favorites && !query} loading={busy} onPress={search} />
      <Text style={ui.caption}>Up to 50 matching messages per chat. Results stay in this view.</Text>
      <Notice text={error} />
    </View>
    {shown && <>
      <Chips label="Source" scrollable value={source} onChange={value => { filter(value); more(12) }}
        options={['All','Notes',...(favorites ? [] : ['Goals']),'Companion','Coach'].map(value => ({value,label:value}))} />
      <Text style={ui.caption}>{shown.length ? shown.length + (shown.length === 1 ? ' result' : ' results') : 'No matches found.'}</Text>
      {shown.slice(0,limit).map(item => <View key={item.source+item.id} style={ui.card}>
        <Text style={ui.caption}>{item.source} · {new Date(item.createdAt).toLocaleDateString()}{item.favorite ? ' ★' : ''}</Text>
        <Text selectable style={ui.text}>{item.text}</Text>
        {item.source === 'Goals' ? <Link label="Open goal" onPress={() => open(item.id)} /> :
          item.source !== 'Notes' && <Link label="Draft as note" onPress={() => draft('memory',item.text)} />}
      </View>)}
      {shown.length > limit && <Link label="Show more" onPress={() => more(limit+12)} />}
    </>}
  </>
}

function GoalKits({ api,open }: { api: Api; open: Open }) {
  const mounted = React.useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } },[])
  const [kit,pick] = useState(0)
  const [name,rename] = useState(templates[0][0])
  const [steps,edit] = useState(templates[0].slice(1).join('\n'))
  const [days, due] = useState('none')
  const {busy,error,run,setError} = useTask()
  const targetDate = days === 'none' ? null : shiftDay(localDay(),Number(days))
  const issue = goalError(name,'',targetDate ?? '',steps)
  function select(i: number) {
    if (i === kit) return
    const change = () => { pick(i); rename(templates[i][0]); edit(templates[i].slice(1).join('\n')); setError('') }
    if (name === templates[kit][0] && steps === templates[kit].slice(1).join('\n')) change()
    else Alert.alert('Replace your edits?', 'Switching kits replaces the title and steps.', [{text:'Cancel'},{text:'Replace',onPress:change}])
  }
  return <View style={ui.card}>
    <Text style={ui.label}>Choose a starting point</Text>
    <Chips label="Goal kit" value={String(kit)} disabled={busy} onChange={v => select(Number(v))}
      options={templates.map(([label],i) => ({value:String(i),label}))} />
    <Text style={ui.label}>Goal title</Text>
    <TextInput style={ui.input} accessibilityLabel="Goal title" editable={!busy} value={name} onChangeText={rename} />
    <Text style={ui.label}>Steps · one per line</Text>
    <TextInput style={[ui.input,s.writing]} multiline accessibilityLabel="Steps" editable={!busy} value={steps} onChangeText={edit} />
    <Chips label="Deadline" value={days} disabled={busy} onChange={due}
      options={['none','0','7','14','30'].map(value => ({value,label:value === 'none' ? 'No date' : value === '0' ? 'Today' : value+' days'}))} />
    <Notice text={issue || error} />
    <Action label="Create goal" disabled={!!issue} loading={busy} onPress={() => run(async () => {
      const goal = await api.addGoal({title:name.trim(),details:'',targetDate,steps:steps.split('\n').map(t => t.trim()).filter(Boolean)})
      if (mounted.current) open(goal.id)
    })} />
  </View>
}

function Journal({ api,initial,answers,change }: {
  api: Api; initial: number; answers: Record<string,string[]>; change: (key: string,fields: string[],expected?: string[]) => void
}) {
  const [index,pick] = useState(initial)
  const [saved,mark] = useState(false)
  const {busy,error,run,setError} = useTask()
  const sheet = worksheets[index]
  const key = sheet[0]
  const fields = answers[key] ?? []
  const text = compose(sheet,fields,localDay())
  const length = Array.from(text).length
  return <>
    <Chips label="Writing prompts" scrollable value={String(index)} disabled={busy}
      options={worksheets.map(([label],i) => ({label,value:String(i)}))}
      onChange={value => {pick(Number(value));mark(false);setError('')}} />
    <View style={ui.card}>
      <Text style={ui.heading}>{key}</Text>
      <Text style={ui.caption}>Skip any question. Unsaved entries last until sign-out or app restart.</Text>
      {sheet.slice(1).map((label,i) => <View style={s.stack} key={label}>
        <Text style={ui.label}>{label}</Text>
        <TextInput accessibilityLabel={label} multiline editable={!busy} style={[ui.input,s.answer]} value={fields[i] ?? ''}
          onChangeText={value => {const next = fields.slice(); next[i] = value; change(key,next); mark(false)}} />
      </View>)}
      <Text style={length > 500 ? ui.error : ui.caption}>{length} / 500 including headings and date</Text>
      <Notice text={error} />
      {saved && <Text accessibilityLiveRegion="polite" style={s.success}>Saved in Memory</Text>}
      <Action label="Save to Memory" disabled={!text || length > 500} loading={busy} onPress={() => run(async () => {
        Keyboard.dismiss()
        await api.addNote(text,index === 4 ? 'work' : 'personal')
        change(key,[],fields); mark(true)
      })} />
    </View>
  </>
}

function Prompts({draft}: {draft: Draft}) {
  const [language,choose] = useState('English')
  const [recipient,to] = useState('Companion')
  return <>
    <Chips label="Language" value={language} onChange={choose} options={options(['English','Hinglish'])} />
    <Chips label="Chat" value={recipient} onChange={to} options={options(['Companion','Career Coach'])} />
    <Text style={ui.caption}>Pick a draft to edit in chat. You decide when to send.</Text>
    {prompts.filter(([key]) => key === (recipient === 'Companion' ? 'companion' : 'coach')).map(([key,title,en,hi]) => {
      const text = language === 'English' ? en : hi
      return <Pressable key={title} accessibilityRole="button" onPress={() => draft(key,text)}
        style={({pressed}) => [ui.card,pressed && s.pressed]}>
        <View style={ui.row}><Text style={[ui.label,s.expand]}>{title}</Text><Feather name="arrow-up-right" size={20} color={c.accent} /></View>
        <Text style={ui.body}>{text}</Text>
      </Pressable>
    })}
  </>
}

const options = (labels: string[]) => labels.map(value => ({value,label:value}))
const minutes = (values: number[]) => values.map(value => ({value:String(value),label:value+' min'}))

function Breathe() {
  const [duration,length] = useState('1')
  const [pace,speed] = useState('3')
  const [since,begin] = useState<number>()
  const [elapsed,tick] = useState(0)
  const total = Number(duration)*60
  const phase = breath(elapsed,total,Number(pace))
  useEffect(() => {
    if (since === undefined) return
    const timer = setInterval(() => {
      const seconds = (Date.now()-since)/1000
      tick(seconds)
      if (seconds >= total) begin(undefined)
    },250)
    return () => clearInterval(timer)
  },[since,total])
  const running = since !== undefined
  const motion = useMotion()
  const bloom = useRef(new Animated.Value(0)).current
  const open = running && phase.label === 'Breathe in'
  useEffect(() => {
    if (!motion) { bloom.setValue(0); return }
    const move = Animated.timing(bloom,{toValue:open ? 1 : 0,duration:running ? Number(pace)*1000 : 600,
      easing:Easing.inOut(Easing.sin),useNativeDriver:true})
    move.start()
    return () => move.stop()
  },[open,running,motion,pace,bloom])
  const reset = () => {begin(undefined);tick(0)}
  return <>
    <ImageBackground source={photos.breathe} resizeMode="cover" accessible={false} style={s.scene}><View style={s.dark}>
      <Text accessibilityLiveRegion="polite" style={s.phase}>{running || elapsed ? phase.label : 'Ready when you are'}</Text>
      <Animated.View style={[s.lotus,{transform:[{scale:bloom.interpolate({inputRange:[0,1],outputRange:[.78,1.12]})}]}]}>
        <Icon3D name="breathe" size={190} float /></Animated.View>
      <Text style={s.number}>{phase.left ? phase.count : '✓'}</Text>
      <Text style={s.white}>{phase.left} seconds left</Text>
    </View></ImageBackground>
    <View style={ui.card}>
      <Text style={ui.label}>Duration</Text>
      <Chips label="Duration" options={minutes([1,2,3,5])} disabled={running} value={duration} onChange={v => {reset();length(v)}} />
      <Text style={ui.label}>Seconds per inhale and exhale</Text>
      <Chips label="Pace" options={options(['3','5'])} disabled={running} value={pace} onChange={v => {reset();speed(v)}} />
      <Text style={ui.caption}>Follow a comfortable rhythm. Leaving this screen ends the exercise.</Text>
      <Action label={running ? 'Stop' : elapsed ? 'Start again' : 'Start breathing'} onPress={() => {
        reset(); if (!running) begin(Date.now())
      }} />
    </View>
  </>
}

function FocusPlan({start}: {start: (minutes: number) => void}) {
  const [time,available] = useState('60')
  const [work,focus] = useState('25')
  const [rest,pause] = useState('5')
  const {count,pauses,spare} = timeBlocks(Number(time),Number(work),Number(rest))
  return <View style={ui.card}>
    <Text style={ui.label}>Available time</Text>
    <Chips label="Available time" options={minutes([15,30,45,60,90,120,180])} value={time} onChange={available} />
    <Text style={ui.label}>Focus session</Text>
    <Chips label="Focus session" options={minutes([5,15,25])} value={work} onChange={focus} />
    <Text style={ui.label}>Break between sessions</Text>
    <Chips label="Break" options={minutes([5,10,15])} value={rest} onChange={pause} />
    <View style={s.summary}>
      <Text style={ui.heading}>{count * Number(work)} min of focus</Text>
      <Text style={ui.body}>{count} × {work} min focus · {pauses} × {rest} min break</Text>
      <Text style={ui.body}>{spare} min left over</Text>
    </View>
    <Text style={ui.caption}>{count ? 'Starts one timer on Home. Take breaks and restart each session yourself.' : 'Choose a shorter session or allow more time.'}</Text>
    <Action label="Start first session" disabled={!count} onPress={() => start(Number(work))} />
  </View>
}

const s = StyleSheet.create({
  stack: { gap:8 },
  section: { ...ui.label,fontWeight:'700',letterSpacing: -.2 },
  grid: { flexDirection:'row',flexWrap:'wrap',gap:8 },
  tile: { flexGrow:1,flexBasis:'46%',minWidth:136 },
  tileCard: { flex:1,backgroundColor:c.surface,borderRadius:24,boxShadow:raised },
  stage: { margin:8,height:116,borderRadius:18,backgroundColor:c.accentSoft,alignItems:'center',justifyContent:'center' },
  tileText: { paddingHorizontal:16,paddingTop:4,paddingBottom:16,gap:4 },
  shortcut: { flexGrow:1,flexBasis:64 },
  shortcutCard: { flex:1,boxShadow:raised,backgroundColor:c.surface,borderRadius:18,paddingVertical:16,paddingHorizontal:4,alignItems:'center',gap:8 },
  pressed: { backgroundColor:c.accentSoft },
  caption: { ...ui.caption,color:c.ink,fontWeight:'600',textAlign:'center' },
  expand: { flex:1,gap:4 },
  line: { minHeight:48,borderTopWidth:StyleSheet.hairlineWidth,borderColor:c.border },
  done: { color:c.doneInk,textDecorationLine:'line-through' },
  writing: { minHeight:132,textAlignVertical:'top' },
  answer: { minHeight:72,maxHeight:180,textAlignVertical:'top' },
  success: { ...ui.label,color:c.doneInk },
  scene: { backgroundColor:c.navy,borderRadius:28,overflow:'hidden' },
  dark: { backgroundColor:c.coverShade,alignItems:'center',padding:24,gap:16 },
  phase: { ...ui.heading,color:c.white,textAlign:'center' },
  lotus: { height:190,justifyContent:'center' },
  number: { color:c.white,fontSize:type.display,fontWeight:'700' },
  white: { ...ui.body,color:c.white },
  summary: { backgroundColor:c.accentSoft,padding:16,borderRadius:18,gap:4 },
})
