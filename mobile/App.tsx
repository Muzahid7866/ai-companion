import React, { useState } from 'react'
import { Animated, ActivityIndicator, Easing, View, StyleSheet, Pressable, StatusBar, useWindowDimensions } from 'react-native'
import { Text } from './src/components/Text'
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Image } from 'react-native'
import { Icon3D, MotionProvider, useMotion } from './src/components/Motion'
import { logoFrames } from './src/theme/logo3d'
import type { Object3D } from './src/theme/icons3d'
import { useBack } from './src/hooks/useBack'
import { useKeyboard } from './src/hooks/useKeyboard'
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
const icons: Record<NavTab, Object3D> = { Home: 'home', Chat: 'chat', Goals: 'goals', Memory: 'memory', Profile: 'profile' }
const tabs: NavTab[] = ['Home', 'Chat', 'Goals', 'Memory', 'Profile']

/** The selected object steps forward out of the bar. */
function NavItem({ tab, selected, disabled, onPress }: { tab: NavTab; selected: boolean; disabled: boolean; onPress: () => void }) {
  const motion = useMotion()
  const raised = React.useRef(new Animated.Value(selected ? 1 : 0)).current
  React.useEffect(() => {
    if (!motion) { raised.setValue(selected ? 1 : 0); return }
    const move = Animated.spring(raised, { toValue: selected ? 1 : 0, speed: 16, bounciness: selected ? 12 : 0, useNativeDriver: true })
    move.start()
    return () => move.stop()
  }, [selected, motion, raised])
  return <Pressable accessibilityRole="tab" accessibilityLabel={tab} accessibilityState={{ selected, disabled }}
    disabled={disabled} onPress={onPress} style={s.tab}>
    <Animated.View style={{ opacity: raised.interpolate({ inputRange: [0, 1], outputRange: [.5, 1], extrapolate: 'clamp' }),
      transform: [{ perspective: 400 }, { translateY: raised.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) },
        { rotateY: raised.interpolate({ inputRange: [0, 1], outputRange: ['-35deg', '0deg'] }) },
        { scale: raised.interpolate({ inputRange: [0, 1], outputRange: [.86, 1.16] }) }] }}>
      <Icon3D name={icons[tab]} size={30} />
    </Animated.View>
    <Text numberOfLines={1} adjustsFontSizeToFit style={[s.navText, selected && s.activeText]}>{tab}</Text>
  </Pressable>
}

function SignedIn({ account, typing, lock, tab, setTab }: {
  account: Account; typing: boolean; lock: AppLock; tab: Tab; setTab: (tab: Tab) => void
}) {
  const { bottom } = useSafeAreaInsets()
  const entered = React.useRef(new Animated.Value(1)).current
  const motion = useMotion()
  const [focus, update] = useState(() => freshFocus(15))
  const saved = useFocusSave(account.api!, focus)
  React.useLayoutEffect(() => {
    if (!motion) return
    entered.setValue(0)
    const enter = Animated.timing(entered, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true })
    enter.start()
    return () => { enter.stop(); entered.setValue(1) }
  }, [tab, motion, entered])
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
    <Animated.View style={[s.content, { backgroundColor: colors.background,
      opacity: entered.interpolate({ inputRange: [0, 1], outputRange: [.3, 1] }),
      transform: [{ perspective: 1200 }, { translateY: entered.interpolate({ inputRange: [0, 1], outputRange: [22, 0] }) },
        { scale: entered.interpolate({ inputRange: [0, 1], outputRange: [.97, 1] }) }] }]}>
      {tab === 'Profile' ? <Profile account={account} previews={previews} lock={lock} /> :
        <Workspace journal={journal} focus={focus} update={update} motion={motion} saved={saved} tab={tab} navigate={setTab} persona={persona} choose={choose} api={account.api!}
          drafts={drafts} edit={edit} typing={typing} fixture={account.fixture} showPreviews={previews.enabled} agree={agree} />}
    </Animated.View>
    {!typing && <View style={s.nav}>{tabs.map(t => <NavItem key={t} tab={t} selected={t === shown} disabled={account.busy}
      onPress={() => { account.resetError(); setTab(t) }} />)}</View>}
    <View style={{ height: bottom, backgroundColor: typing ? colors.background : colors.surface }} />
  </>
}

export default function App() {
  return <MotionProvider><Main /></MotionProvider>
}

function Main() {
  const account = useSession()
  const lock = useAppLock(!!account.expiresAt)
  const keyboard = useKeyboard()
  const typing = keyboard > 0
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
        <Image source={logoFrames[4]} style={s.mark} />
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
  mark: { height: 42, width: 42 },
  brand: { flex: 1, fontSize: type.heading, fontWeight: '700', color: colors.ink, letterSpacing: -.2 },
  stage: { fontSize: type.caption, fontWeight: '600', color: colors.muted, paddingHorizontal: 12,
    paddingVertical: 4, borderRadius: 20, borderWidth: 1, borderColor: colors.border },
  content: { flex: 1 },
  nav: { flexDirection: 'row', backgroundColor: colors.surface, padding: 8, gap: 4,
    borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  tab: { flexGrow: 1, flexShrink: 1, minWidth: 46, minHeight: 52, gap: 4, justifyContent: 'center', alignItems: 'center', borderRadius: 16 },
  navText: { fontSize: type.caption, color: colors.muted },
  activeText: { color: colors.accent, fontWeight: '700' },
})
