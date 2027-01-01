import React, { useState } from 'react'
import { AccessibilityInfo, Animated, ActivityIndicator, View, Text, StyleSheet, Pressable, StatusBar, useWindowDimensions } from 'react-native'
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Keyboard, Image } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useBack } from './src/hooks/useBack'
import { useFocusSave } from './src/hooks/useFocusSave'
import { freshFocus } from './src/services/focus'
import { usePreviews } from './src/hooks/usePreviews'
import { useConsent } from './src/hooks/useConsent'
import { emptyDrafts, updateDraft } from './src/services/drafts'
import type { Persona } from './src/types/contract'
import { Workspace, type Tab } from './src/screens/Workspace'
import { colors, type } from './src/theme/tokens'
import { Action } from './src/components/Action'
import { Profile } from './src/screens/Account'
import { Welcome } from './src/screens/Welcome'
import { Lock } from './src/screens/Lock'
import { useAppLock, type AppLock } from './src/hooks/useAppLock'
import * as Notifications from 'expo-notifications'
import { useSession, type Account } from './src/hooks/useSession'

type NavTab = Exclude<Tab, 'Mood' | 'Progress' | 'Tools'>
const icons = { Home: 'home', Chat: 'message-circle', Goals: 'target', Memory: 'bookmark', Profile: 'user' } as const
const tabs: NavTab[] = ['Home', 'Chat', 'Goals', 'Memory', 'Profile']

function SignedIn({ account, typing, lock, tab, setTab }: {
  account: Account; typing: boolean; lock: AppLock; tab: Tab; setTab: (tab: Tab) => void
}) {
  const { bottom } = useSafeAreaInsets()
  const opacity = React.useRef(new Animated.Value(1)).current
  const [motion, setMotion] = useState(false)
  const [focus, update] = useState(() => freshFocus(15))
  const saved = useFocusSave(account.api!, focus)
  const motionAllowed = React.useRef(false)
  React.useEffect(() => {
    let pending = true
    const update = (reduced: boolean) => {
      motionAllowed.current = !reduced
      setMotion(!reduced)
      if (reduced) opacity.setValue(1)
    }
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', reduced => {
      pending = false
      update(reduced)
    })
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (pending) update(reduced)
    }).catch(() => {})
    return () => { pending = false; subscription.remove() }
  }, [opacity])
  React.useLayoutEffect(() => {
    if (!motionAllowed.current) return
    opacity.setValue(.84)
    const fade = Animated.timing(opacity, { toValue: 1, duration: 140, useNativeDriver: true })
    fade.start()
    return () => { fade.stop(); opacity.setValue(1) }
  }, [tab, opacity])
  // The only notification is the daily check-in, so a tap on it opens Mood.
  const opened = Notifications.useLastNotificationResponse()
  React.useEffect(() => {
    if (!opened) return
    Notifications.clearLastNotificationResponse()
    setTab('Mood')
  }, [opened])
  // These open from Home, so Home stays selected.
  const shown = tab === 'Mood' || tab === 'Progress' || tab === 'Tools' ? 'Home' : tab
  const [persona, choose] = useState<Persona>('companion')
  const journal = useState<Record<string,string[]>>({})
  const [drafts, edit] = React.useReducer(updateDraft, emptyDrafts)
  const previews = usePreviews()
  const agree = useConsent(account.email, account.fixture)
  useBack(tab !== 'Home', () => {
    if (!account.busy) { account.resetError(); setTab('Home') }
  })
  return <>
    <Animated.View style={[s.content, { opacity, backgroundColor: colors.background }]}>
      {tab === 'Profile' ? <Profile account={account} previews={previews} lock={lock} /> :
        <Workspace journal={journal} focus={focus} update={update} motion={motion} saved={saved} tab={tab} navigate={setTab} persona={persona} choose={choose} api={account.api!}
          drafts={drafts} edit={edit} typing={typing} fixture={account.fixture} showPreviews={previews.enabled} agree={agree} />}
    </Animated.View>
    {!typing && <View style={s.nav}>{tabs.map(t => <Pressable accessibilityRole="tab" accessibilityLabel={t}
      accessibilityState={{ selected: t === shown, disabled: account.busy }}
      disabled={account.busy} key={t} onPress={() => { account.resetError(); setTab(t) }}
      style={s.tab}>
      <Feather name={icons[t]} size={19} color={t === shown ? colors.accent : colors.muted} />
      <Text numberOfLines={1} adjustsFontSizeToFit style={[s.navText, t === shown && s.activeText]}>{t}</Text>
    </Pressable>)}</View>}
    <View style={{ height: bottom, backgroundColor: typing ? colors.background : colors.surface }} />
  </>
}

export default function App() {
  const account = useSession()
  const lock = useAppLock(!!account.expiresAt)
  // Edge-to-edge Android doesn't resize the window, so the app makes room for the keyboard itself.
  const [keyboard, setKeyboard] = useState(Keyboard.metrics()?.height ?? 0)
  const typing = keyboard > 0
  React.useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', event => setKeyboard(event.endCoordinates.height))
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(0))
    return () => { show.remove(); hide.remove() }
  }, [])
  const { width } = useWindowDimensions()
  // The signed-out screen draws its own navy header up to the status bar.
  const signedOut = account.configured && !account.blocked && !account.expiresAt
  // Home starts with a dark section that includes the app header and the status bar.
  const inside = account.configured && !account.blocked && !!account.expiresAt && lock.ready && !lock.locked
  const [tab, setTab] = useState<Tab>('Home')
  React.useEffect(() => { if (!account.expiresAt) setTab('Home') }, [account.expiresAt])
  const home = inside && tab === 'Home'
  const dark = signedOut || home
  return <SafeAreaProvider><SafeAreaView edges={signedOut || inside ? ['top', 'left', 'right'] : undefined}
    style={[s.safe, dark && { backgroundColor: colors.navy }]}><StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
    <View style={[s.container, { paddingBottom: keyboard }, width > 560 && { maxWidth: 480, alignSelf: 'center', width: '100%' }]}>
      {!signedOut && <View style={[s.header, typing && { display: 'none' }]}>
        <Image source={require('./assets/companion-v2.png')} style={s.mark} />
        <Text numberOfLines={1} adjustsFontSizeToFit style={[s.brand, home && { color: colors.white }]}>Companion</Text>
        <Text style={[s.stage, home && { color: colors.onDark, borderColor: colors.glassEdge }]}>{account.fixture ? 'Local demo' : 'Pilot'}</Text>
      </View>}
      {!account.configured ? <Text style={s.notice}>Set EXPO_PUBLIC_API_BASE_URL to a local or HTTPS origin without /v1.</Text>
        : account.blocked ? <View style={{ padding: 24, gap: 16 }}>
          <Text style={s.navText}>Secure storage is unavailable. Clear the local session before continuing.</Text>
          <Action label="Clear local session" loading={account.busy} onPress={account.resetStorage} />
        </View>
        : account.expiresAt ? (lock.ready ? <>
          <View style={[s.content, lock.locked && { display: 'none' }]}><SignedIn account={account} typing={typing} lock={lock} tab={tab} setTab={setTab} /></View>
          {lock.locked && <Lock lock={lock} account={account} />}
        </> : <ActivityIndicator style={s.content} color={colors.accent} />)
        : !account.ready ? <ActivityIndicator style={s.content} color={colors.white} />
        : <Welcome account={account} typing={typing} />}
    </View>
  </SafeAreaView></SafeAreaProvider>
}
const s = StyleSheet.create({
  notice: { padding: 10, textAlign: 'center', color: colors.accent, backgroundColor: colors.accentSoft, fontWeight: '600' },
  safe: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, gap: 12 },
  mark: { height: 36, width: 36, borderRadius: 11 },
  brand: { flex: 1, fontSize: type.heading, fontWeight: '700', color: colors.ink, letterSpacing: -.75 },
  stage: { fontSize: type.caption, fontWeight: '600', color: colors.muted, paddingHorizontal: 12,
    paddingVertical: 4, borderRadius: 20, borderWidth: 1, borderColor: colors.border },
  content: { flex: 1 },
  nav: { flexDirection: 'row', backgroundColor: colors.surface, padding: 8, gap: 4,
    borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  tab: { flexGrow: 1, flexShrink: 1, minWidth: 46, minHeight: 52, gap: 4, justifyContent: 'center', alignItems: 'center', borderRadius: 16 },
  navText: { fontSize: type.caption, color: colors.muted },
  activeText: { color: colors.accent, fontWeight: '700' },
})
