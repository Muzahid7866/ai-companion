import React, { useEffect, useRef, useState } from 'react'
import { Alert, Animated, AppState, ImageBackground, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { Chips, Link, ui } from './ui'
import { colors as c } from '../theme/tokens'
import { clockText, freshFocus, timeLeft, toggleFocus, type Focus } from '../services/focus'
import type { FocusSave } from '../hooks/useFocusSave'
import type { DraftKey, Drafts, Change } from '../services/drafts'

const prompts = [
  { key: 'companion', label: 'Plan my day', en: 'Help me plan my day. Ask about my priorities one at a time.',
    hi: 'Mera din plan karne mein help karo. Meri priorities ek-ek karke poochho.' },
  { key: 'coach', label: 'Practice an interview', en: 'Run a practice interview. Ask about the role first, then give me one question at a time.',
    hi: 'Mera mock interview lo. Pehle role poochho, phir ek baar mein ek sawaal poochho.' },
  { key: 'coach', label: 'Break down a goal', en: 'Help me turn a goal into three small steps. Ask me what I want to achieve.',
    hi: 'Mere goal ko teen chhote steps mein baanto. Pehle mujhse mera goal poochho.' },
  { key: 'memory', label: 'Daily journal', en: 'A small win today:\n\nWhat I learned:\n\nOne thing for tomorrow:',
    hi: 'Aaj ki chhoti jeet:\n\nMaine kya seekha:\n\nKal ka ek kaam:' },
] as const

type Props = {
  focus: Focus
  update: (timer: Focus) => void
  motion: boolean
  saved: FocusSave
  drafts: Drafts
  edit: (change: Change) => void
  open: (key: DraftKey) => void
  voice: () => void
  recipient: string
}

const destinations = { companion: 'Companion', coach: 'Career Coach', memory: 'Saved notes' }
const languages = [{ value: 'en', label: 'English' }, { value: 'hi', label: 'Hinglish' }] as const

export function HomeTools({ focus, update, motion, saved, drafts, edit, open, voice, recipient }: Props) {
  const { width, fontScale } = useWindowDimensions()
  const stacked = width < 340 || fontScale > 1.15
  const [panel, setPanel] = useState<'timer' | 'prompts'>()
  const [language, setLanguage] = useState<'en' | 'hi'>('en')
  const [now, setNow] = useState(Date.now)
  const remaining = timeLeft(focus, now)
  const started = focus.deadline !== null || focus.remaining !== focus.duration
  const running = focus.deadline !== null && remaining > 0
  const pulse = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (!running) return
    const tick = () => setNow(Date.now())
    const interval = setInterval(tick, 1000)
    const sub = AppState.addEventListener('change', state => { if (state === 'active') tick() })
    return () => { clearInterval(interval); sub.remove() }
  }, [running])
  useEffect(() => {
    if (!motion || !running) return
    const animation = Animated.loop(Animated.sequence([1, 0].map(toValue =>
      Animated.timing(pulse, { toValue, duration: 1600, useNativeDriver: true, isInteraction: false }))))
    animation.start()
    return () => { animation.stop(); pulse.setValue(0) }
  }, [motion, running, pulse])

  const reveal = useRef(new Animated.Value(1)).current
  React.useLayoutEffect(() => {
    if (!motion || !panel) return
    reveal.setValue(0)
    const show = Animated.timing(reveal, { toValue: 1, duration: 180, useNativeDriver: true })
    show.start()
    return () => { show.stop(); reveal.setValue(1) }
  }, [panel, motion, reveal])
  const card = [ui.card, { opacity: reveal, transform: [{ translateY:
    reveal.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }]

  function usePrompt(key: DraftKey, text: string) {
    const apply = () => { edit({ key, text }); open(key) }
    if (!drafts[key] || drafts[key] === text) return apply()
    Alert.alert('Replace your draft?', 'You have unsaved text in ' + destinations[key] + '.', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Keep draft', onPress: () => open(key) },
      { text: 'Replace', style: 'destructive', onPress: apply },
    ])
  }

  const status = !started ? 'Focus timer' : !remaining ? 'Session complete' : running ? 'Focusing' : 'Paused'
  const minutes = focus.duration / 60000
  return <View style={{ gap: 10 }}>
    <ImageBackground source={require('../../assets/twilight.png')} style={s.hero} accessible={false}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: panel === 'timer' }}
        onPress={() => setPanel(panel === 'timer' ? undefined : 'timer')} style={s.banner}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={s.title}>{status}</Text>
          <Text style={s.subtitle}>{started ? clockText(remaining) : '5, 15 or 25 minutes'}</Text>
        </View>
        <View style={s.clock}>
          <Animated.View style={[s.halo, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0, .32] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] }) }] }]} />
          <Feather name={remaining ? 'clock' : 'check'} color={c.navy} size={22} />
        </View>
      </Pressable>
    </ImageBackground>
    {panel === 'timer' && <Animated.View style={card}>
      {!started && <Chips label="Session length" options={[5, 15, 25].map(n => ({ label: n + ' min', value: String(n) }))}
        value={String(minutes)} onChange={v => update(freshFocus(Number(v)))} />}
      <View style={ui.track} accessible accessibilityRole="progressbar" accessibilityLabel="Focus session"
        accessibilityValue={{ text: clockText(remaining) + ' remaining' }}>
        <View style={{ backgroundColor: c.accent, height: 8, width: `${100 * (1 - remaining / focus.duration)}%` }} />
      </View>
      <Text style={ui.caption}>Switch tabs anytime. Closing the app or signing out ends the timer. No alarms. A finished session is saved in your account.</Text>
      {saved.state === 'saved' && !running && <Text accessibilityLiveRegion="polite" style={ui.label}>Saved to your progress.</Text>}
      {saved.state === 'failed' && <View style={ui.between}>
        <Text accessibilityRole="alert" style={ui.error}>Couldn’t confirm that this session was saved.</Text>
        <Link label="Save again" onPress={saved.retry} />
      </View>}
      <View style={ui.between}>
        <Link label={running ? 'Pause' : !remaining ? 'Start again' : started ? 'Resume' : 'Start ' + minutes + ' min'}
          onPress={() => { const time = Date.now(); setNow(time); update(toggleFocus(focus, time)) }} />
        {started && <Link label="Reset" onPress={() => update(freshFocus(minutes))} />}
        <Link label="Hide" onPress={() => setPanel(undefined)} />
      </View>
    </Animated.View>}
    <View style={[s.actions, stacked && { flexDirection: 'column' }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={'Voice note to ' + recipient} onPress={voice}
        style={({ pressed }) => [s.action, stacked && s.stacked, { backgroundColor: '#D9F4EF' }, pressed && s.pressed]}>
        <Feather name="mic" size={19} color="#166356" />
        <View style={{ flex: 1 }}><Text style={ui.label}>Voice note</Text><Text style={ui.caption}>{recipient} · 30 sec</Text></View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: panel === 'prompts' }}
        onPress={() => setPanel(panel === 'prompts' ? undefined : 'prompts')}
        style={({ pressed }) => [s.action, stacked && s.stacked, pressed && s.pressed]}>
        <Feather name="edit-3" size={19} color={c.accent} />
        <View style={{ flex: 1 }}><Text style={ui.label}>Quick drafts</Text><Text style={ui.caption}>Chat or journal</Text></View>
      </Pressable>
    </View>
    {panel === 'prompts' && <Animated.View style={card}>
      <Chips label="Draft language" options={languages} value={language} onChange={setLanguage} />
      <Text style={ui.caption}>Edit before sending or saving. Nothing is sent automatically.</Text>
      {prompts.map(item => <Pressable key={item.label} accessibilityRole="button"
        onPress={() => usePrompt(item.key, item[language])} style={({ pressed }) => [s.option, pressed && s.pressed]}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={ui.label}>{item.label}</Text><Text style={ui.caption}>{destinations[item.key]}</Text>
        </View>
        <Feather name="arrow-up-right" color={c.accent} size={18} />
      </Pressable>)}
    </Animated.View>}
  </View>
}

const s = StyleSheet.create({
  hero: { backgroundColor: c.navy, borderRadius: 22, overflow: 'hidden' },
  banner: { ...ui.row, minHeight: 100, padding: 18, backgroundColor: 'rgba(9,18,56,.24)' },
  title: { fontSize: 21, fontWeight: '700', letterSpacing: -.5, color: c.white },
  subtitle: { fontSize: 15, color: c.white, fontVariant: ['tabular-nums'] },
  clock: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#B4FFF3', alignItems: 'center', justifyContent: 'center' },
  halo: { ...StyleSheet.absoluteFill, borderRadius: 22, backgroundColor: '#B4FFF3' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { ...ui.row, flexBasis: 132, flexGrow: 1, borderRadius: 16, backgroundColor: c.accentSoft, padding: 12, gap: 8 },
  stacked: { flexBasis: 'auto', flexGrow: 0 },
  option: { ...ui.row, minHeight: 56, borderTopWidth: 1, borderColor: c.border, paddingTop: 10 },
  pressed: { opacity: .65 },
})
