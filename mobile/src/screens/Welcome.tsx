import React, { useEffect, useRef, useState } from 'react'
import Feather from '@expo/vector-icons/Feather'
import {
  AccessibilityInfo, ActivityIndicator, Animated, Image, ImageBackground, Pressable, ScrollView,
  StyleSheet, Text, TextInput, View, type TextInputProps,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Account } from '../hooks/useSession'
import type { Mode } from '../services/session'
import { confirmError, emailError, passwordError, passwordHint } from '../services/validation'
import { colors, space, type } from '../theme/tokens'
import { useBack } from '../hooks/useBack'
import { Logo3D, Tilt, useMotion } from '../components/Motion'

const landscape = require('../../assets/alpine.png')
const gradient = require('../../assets/button-gradient.png')

function ErrorText({ text }: { text: string }) {
  return text ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.error}>{text}</Text> : null
}

function Field({ label, icon, error, hint, right, ...input }: TextInputProps & {
  label: string
  icon: 'mail' | 'lock'
  error: string
  hint?: string
  right?: React.ReactNode
}) {
  const [focused, setFocused] = useState(false)
  return <View style={s.group}>
    <Text style={s.label}>{label}</Text>
    <View style={[s.field, focused && s.focus, !!error && s.invalid]}>
      <Feather name={icon} size={19} color={focused ? colors.accent : colors.muted} />
      <TextInput {...input} accessibilityLabel={label} style={s.input} placeholderTextColor={colors.muted}
        autoCapitalize="none" autoCorrect={false}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} />
      {right}
    </View>
    {error ? <ErrorText text={error} /> : hint ? <Text style={s.hint}>{hint}</Text> : null}
  </View>
}

function Submit({ label, busy, onPress }: { label: string; busy: boolean; onPress: () => void }) {
  return <Tilt max={6} rest={busy ? .75 : 1} accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={onPress}
    accessibilityState={{ disabled: busy, busy }}>
    <ImageBackground source={gradient} resizeMode="cover" style={s.submit} imageStyle={s.submitImage}>
      {busy ? <ActivityIndicator color={colors.white} /> : <Text style={s.submitText}>{label}</Text>}
    </ImageBackground>
  </Tilt>
}

function Form({ account, mode, change }: { account: Account; mode: Mode; change: (mode: Mode) => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [visible, setVisible] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const registering = mode === 'register'
  const { busy, error, resetError } = account
  const emailIssue = emailError(email)
  const passwordIssue = passwordError(password)
  // Checked here only. The API takes just the email and password.
  const confirmIssue = registering ? confirmError(password, confirm) : ''

  function submit() {
    if (busy) return
    setAttempted(true)
    if (emailIssue || passwordIssue || confirmIssue) return
    void account.authenticate(mode, email, password)
  }
  const edit = (set: (text: string) => void) => (text: string) => { resetError(); set(text) }
  const secret = {
    icon: 'lock' as const, editable: !busy, secureTextEntry: !visible,
    autoComplete: registering ? 'new-password' as const : 'current-password' as const,
    onSubmitEditing: submit, returnKeyType: 'done' as const,
  }

  return <View style={s.form}>
    <Field label="Email" icon="mail" placeholder="name@example.com" autoComplete="email"
      keyboardType="email-address" editable={!busy} value={email} onChangeText={edit(setEmail)}
      error={attempted ? emailIssue : ''} />
    <Field {...secret} label="Password" value={password} onChangeText={edit(setPassword)}
      error={attempted ? passwordIssue : ''} hint={registering ? passwordHint(password) : undefined}
      right={<Pressable accessibilityRole="button" disabled={busy} onPress={() => setVisible(!visible)}
        accessibilityLabel={visible ? 'Hide password' : 'Show password'} style={s.toggle}>
        <Text style={s.link}>{visible ? 'Hide' : 'Show'}</Text>
      </Pressable>} />
    {registering && <Field {...secret} label="Confirm password" value={confirm}
      onChangeText={edit(setConfirm)} error={attempted ? confirmIssue : ''} />}
    <ErrorText text={error} />
    <Submit label={registering ? 'Create account' : 'Log in'} busy={busy} onPress={submit} />
    <View style={s.switch}>
      <Text style={s.switchText}>{registering ? 'Already have an account?' : 'New here?'}</Text>
      <Pressable accessibilityRole="button" disabled={busy} style={s.switchLink}
        onPress={() => change(registering ? 'login' : 'register')}>
        <Text style={s.link}>{registering ? 'Log in' : 'Sign up'}</Text>
      </Pressable>
    </View>
  </View>
}

// The opening plays once per app start, not again after signing out.
let introduced = false

function Intro({ done }: { done: () => void }) {
  const motion = useMotion()
  const mark = useRef(new Animated.Value(0)).current
  const name = useRef(new Animated.Value(0)).current
  const cover = useRef(new Animated.Value(1)).current
  const finish = useRef(done)
  const playing = useRef<Animated.CompositeAnimation>(undefined)
  useEffect(() => {
    let active = true
    void AccessibilityInfo.isReduceMotionEnabled().catch(() => true).then(reduced => { if (active && reduced) finish.current() })
    return () => { active = false; playing.current?.stop() }
  }, [])
  // Starts with the logo's turn, once its frames are ready.
  function play() {
    playing.current = Animated.sequence([
      Animated.spring(mark, { toValue: 1, speed: 6, bounciness: 9, useNativeDriver: true }),
      Animated.timing(name, { toValue: 1, duration: 300, useNativeDriver: true }),
      Animated.timing(cover, { toValue: 0, delay: 350, duration: 300, useNativeDriver: true }),
    ])
    playing.current.start(({ finished }) => { if (finished) finish.current() })
  }
  return <Animated.View style={[StyleSheet.absoluteFill, s.intro, { opacity: cover }]}>
    {motion && <Animated.View style={{ opacity: mark.interpolate({ inputRange: [0, .4], outputRange: [0, 1], extrapolate: 'clamp' }),
      transform: [{ scale: mark.interpolate({ inputRange: [0, 1], outputRange: [.35, 1] }) }] }}>
      <Logo3D size={240} spin onReady={play} />
    </Animated.View>}
    <Animated.Text style={[s.introName, { opacity: name, transform: [{ translateY: name.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}>Companion</Animated.Text>
  </Animated.View>
}

export function Welcome({ account, typing }: { account: Account; typing: boolean }) {
  const [mode, setMode] = useState<Mode>('login')
  const [intro, setIntro] = useState(!introduced)
  const shown = useRef(new Animated.Value(1)).current
  const reduced = useRef(false)
  const scroll = useRef<ScrollView>(null)
  const insets = useSafeAreaInsets()
  const registering = mode === 'register'

  useEffect(() => {
    introduced = true
    AccessibilityInfo.isReduceMotionEnabled().then(value => { reduced.current = value }).catch(() => {})
  }, [])

  function change(next: Mode) {
    if (account.busy || next === mode) return
    account.resetError()
    setMode(next)
    scroll.current?.scrollTo({ y: 0, animated: false })
    if (reduced.current) return
    shown.setValue(0)
    Animated.timing(shown, { toValue: 1, duration: 280, useNativeDriver: true }).start()
  }
  useBack(registering, () => change('login'))

  const slide = {
    opacity: shown,
    transform: [{ translateX: shown.interpolate({ inputRange: [0, 1], outputRange: [registering ? 36 : -36, 0] }) }],
  }
  return <View style={s.screen}>
    <ScrollView ref={scroll} bounces={false} keyboardShouldPersistTaps="handled" contentContainerStyle={s.page}>
      <View style={[s.header, typing && s.headerSmall]}>
        <View style={s.art}><Image source={landscape} style={s.landscape} resizeMode="stretch" accessible={false} /></View>
        <View style={s.brandRow}>
          {registering && <Pressable accessibilityRole="button" accessibilityLabel="Back to log in"
            disabled={account.busy} onPress={() => change('login')} style={s.back}>
            <Feather name="arrow-left" size={22} color={colors.white} />
          </Pressable>}
          <Text numberOfLines={1} adjustsFontSizeToFit style={s.brand}>Companion</Text>
          {account.fixture && <Text style={s.stage}>Demo · Fictional data</Text>}
        </View>
        {!typing && !intro && <View pointerEvents="none" style={s.float}><Logo3D size={148} /></View>}
        {!typing && <Animated.View style={slide}>
          <Text accessibilityRole="header" style={s.heading}>{registering ? 'Create your account' : 'Welcome back'}</Text>
          <Text style={s.subtitle}>{registering ? 'A calm place to talk, plan and remember.' : 'Pick up right where you left off.'}</Text>
        </Animated.View>}
      </View>
      <View style={[s.sheet, { paddingBottom: insets.bottom + space.md }]}>
        <Animated.View style={slide}><Form key={mode} account={account} mode={mode} change={change} /></Animated.View>
      </View>
    </ScrollView>
    {intro && <Intro done={() => setIntro(false)} />}
  </View>
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  page: { flexGrow: 1 },
  header: { minHeight: 310, justifyContent: 'space-between', gap: 80, overflow: 'hidden', backgroundColor: colors.navy,
    paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: 48 },
  headerSmall: { minHeight: 0, paddingBottom: 38 },
  art: { ...StyleSheet.absoluteFill, opacity: .82 },
  landscape: { width: '100%', height: '100%' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  back: { width: 48, height: 48, marginLeft: -14, marginRight: -8, alignItems: 'center', justifyContent: 'center' },
  float: { position: 'absolute', right: 20, top: 40 },
  brand: { flex: 1, fontSize: type.heading, fontWeight: '700', letterSpacing: -.5, color: colors.white },
  stage: { flexShrink: 1, fontSize: type.caption, fontWeight: '600', color: colors.white, backgroundColor: 'rgba(13,19,41,.72)',
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, overflow: 'hidden' },
  heading: { fontSize: 32, lineHeight: 40, letterSpacing: -1.1, fontWeight: '800', color: colors.white },
  subtitle: { marginTop: 4, fontSize: type.body, lineHeight: 23, color: colors.onDark },
  sheet: { flexGrow: 1, marginTop: -26, borderTopLeftRadius: 28, borderTopRightRadius: 28,
    backgroundColor: colors.surface, paddingHorizontal: space.lg, paddingTop: space.lg },
  form: { gap: 16 },
  group: { gap: 8 },
  label: { fontSize: type.body, fontWeight: '600', color: colors.ink },
  field: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, borderRadius: 16, borderWidth: 1.5,
    borderColor: colors.border, backgroundColor: colors.background },
  focus: { borderColor: colors.accent, backgroundColor: colors.surface },
  invalid: { borderColor: colors.danger },
  input: { flex: 1, minWidth: 0, minHeight: 54, paddingHorizontal: 12, fontSize: type.body, color: colors.ink },
  toggle: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 },
  link: { color: colors.accent, fontWeight: '700', fontSize: type.body },
  hint: { color: colors.muted, fontSize: type.caption },
  error: { color: colors.danger, fontSize: type.caption, lineHeight: 21 },
  submit: { minHeight: 56, marginTop: 4, padding: 14, alignItems: 'center', justifyContent: 'center' },
  submitImage: { borderRadius: 28 },
  submitText: { color: colors.white, fontSize: type.body, fontWeight: '700' },
  switch: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center' },
  switchText: { color: colors.muted, fontSize: type.body },
  switchLink: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 },
  intro: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.navy },
  introName: { fontSize: 32, fontWeight: '800', letterSpacing: -.8, color: colors.white },
})
