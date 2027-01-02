import React, { useEffect, useRef, useState } from 'react'
import { Alert, Animated, AppState, ImageBackground, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import { Text } from './Text'
import Feather from '@expo/vector-icons/Feather'
import { Chips, Link, ui } from './ui'
import { Icon3D, Logo3D, Tilt } from './Motion'
import { colors as c, type } from '../theme/tokens'
import { clockText, freshFocus, timeLeft, toggleFocus, type Focus } from '../services/focus'
import type { FocusSave } from '../hooks/useFocusSave'
import type { DraftKey, Drafts, Change } from '../services/drafts'

const prompts = [
  { key: 'companion', icon: 'sun', label: 'Plan my day', en: 'Help me plan my day. Ask about my priorities one at a time.',
    hi: 'Mera din plan karne mein help karo. Meri priorities ek-ek karke poochho.' },
  { key: 'coach', icon: 'coach', label: 'Practice an interview', en: 'Run a practice interview. Ask about the role first, then give me one question at a time.',
    hi: 'Mera mock interview lo. Pehle role poochho, phir ek baar mein ek sawaal poochho.' },
  { key: 'coach', icon: 'goals', label: 'Break down a goal', en: 'Help me turn a goal into three small steps. Ask me what I want to achieve.',
    hi: 'Mere goal ko teen chhote steps mein baanto. Pehle mujhse mera goal poochho.' },
  { key: 'memory', icon: 'journal', label: 'Daily journal', en: 'A small win today:\n\nWhat I learned:\n\nOne thing for tomorrow:',
    hi: 'Aaj ki chhoti jeet:\n\nMaine kya seekha:\n\nKal ka ek kaam:' },
] as const

type Props = {
  greeting: string
  date: string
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

export function HomeTools({ greeting, date, focus, update, motion, saved, drafts, edit, open, voice, recipient }: Props) {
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
  const card = [ui.card, s.below, { opacity: reveal, transform: [{ translateY:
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
  const command = running ? 'Pause' : !remaining ? 'Start again' : started ? 'Resume' : 'Start ' + minutes + ' minute focus session'
  const toggle = () => { const time = Date.now(); setNow(time); update(toggleFocus(focus, time)) }
  return <View style={{ gap: 16 }}>
    <ImageBackground source={require('../../assets/alpine.png')} resizeMode="cover" style={s.hero} accessible={false}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(17,27,46,.42)' }]} />
      <View style={s.welcome}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={s.caption}>{date}</Text>
          <Text accessibilityRole="header" style={s.greeting}>{greeting}</Text>
        </View>
        <Logo3D size={116} />
      </View>
      <View style={s.glass}>
        <View style={s.timer}>
          <Pressable accessibilityRole="button" accessibilityLabel={status + ', ' + clockText(remaining) + '. Timer options'}
            accessibilityState={{ expanded: panel === 'timer' }} onPress={() => setPanel(panel === 'timer' ? undefined : 'timer')}
            style={({ pressed }) => [{ flex: 1 }, pressed && { opacity: .7 }]}>
            <View style={s.status}>
              <Text style={s.caption}>{status}</Text>
              <Feather name={panel === 'timer' ? 'chevron-up' : 'chevron-down'} color={c.onDark} size={16} />
            </View>
            <Text numberOfLines={1} adjustsFontSizeToFit style={s.time}>{clockText(remaining)}</Text>
          </Pressable>
          <View>
            <Animated.View style={[s.halo, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0, .28] }),
              transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) }] }]} />
            <Tilt max={14} accessibilityRole="button" accessibilityLabel={command} onPress={toggle}
              style={s.play}>
              <Feather name={running ? 'pause' : remaining ? 'play' : 'rotate-ccw'} color={c.navy} size={24}
                style={!running && remaining ? { marginLeft: 4 } : undefined} />
            </Tilt>
          </View>
        </View>
        <View style={s.track} accessible accessibilityRole="progressbar" accessibilityLabel="Focus session"
          accessibilityValue={{ text: clockText(remaining) + ' remaining' }}>
          <View style={{ backgroundColor: c.white, borderRadius: 2, height: 4, width: `${100 * (1 - remaining / focus.duration)}%` }} />
        </View>
      </View>
      <View style={[s.actions, stacked && { flexDirection: 'column' }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={'Voice note to ' + recipient} onPress={voice}
          style={({ pressed }) => [s.action, stacked && s.stacked, pressed && s.pressedGlass]}>
          <Icon3D name="voice" size={34} />
          <Text style={s.actionLabel}>Voice note</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: panel === 'prompts' }}
          onPress={() => setPanel(panel === 'prompts' ? undefined : 'prompts')}
          style={({ pressed }) => [s.action, stacked && s.stacked, (pressed || panel === 'prompts') && s.pressedGlass]}>
          <Icon3D name="journal" size={34} />
          <Text style={s.actionLabel}>Quick drafts</Text>
        </Pressable>
      </View>
    </ImageBackground>
    {saved.state === 'failed' && <View style={[ui.card, s.below]}>
      <Text accessibilityRole="alert" style={ui.error}>Couldn’t confirm that this session was saved.</Text>
      <Link label="Save again" onPress={saved.retry} />
    </View>}
    {panel === 'timer' && <Animated.View style={card}>
      {!started && <Chips label="Session length" options={[5, 15, 25].map(n => ({ label: n + ' min', value: String(n) }))}
        value={String(minutes)} onChange={v => update(freshFocus(Number(v)))} />}
      <Text style={ui.caption}>Switch tabs anytime. Closing the app or signing out ends the timer. No alarms. A finished session is saved in your account.</Text>
      {saved.state === 'saved' && !running && <Text accessibilityLiveRegion="polite" style={ui.label}>Saved to your progress.</Text>}
      <View style={ui.between}>
        {started && <Link label="Reset" onPress={() => update(freshFocus(minutes))} />}
        <Link label="Hide" onPress={() => setPanel(undefined)} />
      </View>
    </Animated.View>}
    {panel === 'prompts' && <Animated.View style={card}>
      <Chips label="Draft language" options={languages} value={language} onChange={setLanguage} />
      <Text style={ui.caption}>Edit before sending or saving. Nothing is sent automatically.</Text>
      {prompts.map(item => <Pressable key={item.label} accessibilityRole="button"
        onPress={() => usePrompt(item.key, item[language])} style={({ pressed }) => [s.option, pressed && s.pressed]}>
        <Icon3D name={item.icon} size={48} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={ui.label}>{item.label}</Text><Text style={ui.caption}>{destinations[item.key]}</Text>
        </View>
        <Feather name="arrow-up-right" color={c.accent} size={18} />
      </Pressable>)}
    </Animated.View>}
  </View>
}

const s = StyleSheet.create({
  // Continues the dark app header, so it runs edge to edge.
  hero: { backgroundColor: c.navy, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24, gap: 24,
    borderBottomLeftRadius: 32, borderBottomRightRadius: 32, overflow: 'hidden' },
  below: { marginHorizontal: 16 },
  caption: { fontSize: type.caption, color: c.white },
  greeting: { fontSize: type.heading, fontWeight: '700', letterSpacing: -.2, color: c.white },
  welcome: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  glass: { padding: 16, gap: 16, borderRadius: 24, borderWidth: 1, borderColor: c.glassEdge, backgroundColor: c.photoShade },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  time: { fontSize: type.display, fontWeight: '700', color: c.white, letterSpacing: -1.5, fontVariant: ['tabular-nums'] },
  play: { width: 64, height: 64, borderRadius: 32, backgroundColor: c.white, alignItems: 'center', justifyContent: 'center',
    borderBottomWidth: 4, borderBottomColor: c.onDark },
  halo: { ...StyleSheet.absoluteFill, borderRadius: 32, backgroundColor: c.white },
  track: { height: 4, borderRadius: 2, backgroundColor: c.glassEdge, overflow: 'hidden' },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flex: 1, minHeight: 56, gap: 8, paddingHorizontal: 8,
    borderRadius: 16, backgroundColor: c.glass, borderWidth: 1, borderColor: c.glassEdge },
  actionLabel: { flexShrink: 1, fontSize: type.body, fontWeight: '600', color: c.white },
  pressedGlass: { backgroundColor: c.glassPressed },
  stacked: { flex: 0 },
  option: { ...ui.row, gap: 16, minHeight: 60, borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border, paddingTop: 8 },
  pressed: { opacity: .65 },
})
