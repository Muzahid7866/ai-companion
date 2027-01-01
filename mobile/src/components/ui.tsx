import React, { useRef, useState } from 'react'
import { Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { ApiError } from '../services/api'
import { colors as c, space, type } from '../theme/tokens'
import { photos, type Photo } from '../theme/photos'

export function explain(e: unknown) {
  if (e instanceof ApiError) {
    switch (e.status) {
      case 400: return 'Check what you entered and try again.'
      case 403: return 'That password is not correct.'
      case 404: return 'This item is no longer available. Reload and try again.'
      case 413: return 'Recording too large. Try a shorter one.'
      case 429: return 'Usage limit reached. Please try again later.'
      case 408: return 'Request timed out. Reload to check before trying again.'
      case 409: return 'A request is already in progress. Wait for it to finish, then reload.'
      case 502: return 'Unexpected server response. Reload to check what was saved.'
      case 500: return 'Server error. Reload to check what was saved before trying again.'
      case 503: return 'Replies are unavailable right now. Try again later.'
      case 401: return 'Session expired.'
    }
  }
  return 'Couldn’t confirm the request. Reload to check before trying again.'
}

/** Runs one task at a time. limit replaces the 429 text, which is not always the daily AI limit. */
export function useTask(limit?: string) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  async function run(task: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try { await task() }
    catch (e) { setError(limit && e instanceof ApiError && e.status === 429 ? limit : explain(e)) }
    finally { lock.current = false; setBusy(false) }
  }
  return { busy, run, error, setError }
}

export function Link({ label, onPress, disabled, danger }: {
  label: string; onPress: () => void; disabled?: boolean; danger?: boolean
}) {
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
    style={({ pressed }) => [ui.link, { opacity: pressed || disabled ? .45 : 1 }]}>
    <Text style={[ui.bold, danger && { color: c.danger }]}>{label}</Text>
  </Pressable>
}

export function Notice({ text }: { text: string }) {
  return text ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={ui.error}>{text}</Text> : null
}

export function confirm(title: string, body: string, action: () => void, label = 'Delete') {
  Alert.alert(title, body, [{ text: 'Cancel', style: 'cancel' }, { text: label, style: 'destructive', onPress: action }])
}

export type Icon = React.ComponentProps<typeof Feather>['name']

export function RowIcon({ name }: { name: Icon }) {
  return <View style={ui.iconBox}><Feather name={name} size={18} color={c.accent} /></View>
}

/** A feature's photo with its icon as a small badge. The text beside it says what it is. */
export function PhotoIcon({ photo, name, size = 44 }: { photo: Photo; name: Icon; size?: number }) {
  return <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}>
    <Image source={photos[photo]} resizeMode="cover" style={{ width: size, height: size, borderRadius: 14 }} />
    <View style={ui.badge}><Feather name={name} size={12} color={c.accent} /></View>
  </View>
}

export function SettingLabel({ name, label }: { name: Icon; label: string }) {
  return <View style={[ui.row, { flexShrink: 1 }]}>
    <RowIcon name={name} />
    <Text style={[ui.label, { flexShrink: 1 }]}>{label}</Text>
  </View>
}

export function Header({ title, back, disabled }: { title: string; back: () => void; disabled?: boolean }) {
  return <View style={ui.row}>
    <Pressable accessibilityRole="button" accessibilityLabel="Back" disabled={disabled} onPress={back} style={ui.back}>
      <Feather name="arrow-left" size={21} color={c.accent} />
    </Pressable>
    <Text accessibilityRole="header" style={[ui.heading, { flex: 1 }]}>{title}</Text>
  </View>
}

/** A row of options where one is selected. */
export function Chips<T extends string>({ options, value, onChange, disabled, label, scrollable }: {
  scrollable?: boolean
  options: ReadonlyArray<{ value: T; label: string }>; value: T; onChange: (value: T) => void; disabled?: boolean; label: string
}) {
  const group = <View accessibilityRole="radiogroup" accessibilityLabel={label}
    style={[ui.chips, scrollable && { flexWrap: 'nowrap' }]}>
    {options.map(option => {
      const selected = option.value === value
      return <Pressable key={option.value} accessibilityRole="radio" accessibilityState={{ selected, checked: selected, disabled }}
        accessibilityLabel={option.label} disabled={disabled} onPress={() => onChange(option.value)}
        style={[ui.chip, selected && { backgroundColor: c.accent, borderColor: c.accent }]}>
        <Text style={[ui.chipText, selected && { color: c.white }]}>{option.label}</Text>
      </Pressable>
    })}
  </View>
  return scrollable ? <ScrollView horizontal keyboardShouldPersistTaps="handled"
    showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>{group}</ScrollView> : group
}

export type MenuItem = { label: string; icon: Icon; onPress: () => void; danger?: boolean }

/** A bottom sheet, because an Android alert holds only three buttons. */
export function Menu({ title, items, close }: { title: string; items: MenuItem[]; close: () => void }) {
  return <Modal visible transparent animationType="fade" onRequestClose={close} statusBarTranslucent navigationBarTranslucent>
    <Pressable accessibilityLabel="Close menu" style={ui.shade} onPress={close}>
      <View style={ui.sheet} onStartShouldSetResponder={() => true}>
        <Text numberOfLines={2} style={[ui.caption, { paddingHorizontal: 8, paddingBottom: 8 }]}>{title}</Text>
        <ScrollView style={{ flexGrow: 0 }}>
          {items.map(item => <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={item.label}
            onPress={() => { close(); item.onPress() }} style={({ pressed }) => [ui.option, pressed && { backgroundColor: c.accentSoft }]}>
            <Feather name={item.icon} size={19} color={item.danger ? c.danger : c.accent} />
            <Text style={[ui.text, item.danger && { color: c.danger }]}>{item.label}</Text>
          </Pressable>)}
        </ScrollView>
      </View>
    </Pressable>
  </Modal>
}

export const ui = StyleSheet.create({
  iconBox: { width: 36, height: 36, borderRadius: 12, backgroundColor: c.accentSoft,
    alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', right: -4, bottom: -4, width: 22, height: 22, borderRadius: 11, backgroundColor: c.surface,
    alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  page: { padding: space.sm, gap: 16, paddingBottom: 32 },
  title: { fontSize: type.heading, fontWeight: '700', color: c.ink, letterSpacing: -1 },
  heading: { fontSize: type.heading, fontWeight: '700', color: c.ink, letterSpacing: -.5 },
  label: { fontSize: type.body, fontWeight: '600', color: c.ink },
  body: { fontSize: type.body, lineHeight: 23, color: c.muted },
  caption: { fontSize: type.caption, color: c.muted, flexShrink: 1 },
  text: { color: c.ink, fontSize: type.body, lineHeight: 23 },
  card: { backgroundColor: c.surface, padding: 16, gap: 12, borderRadius: 24 },
  input: { color: c.ink, backgroundColor: c.surface, minHeight: 50, borderWidth: 1, borderColor: c.border,
    padding: 12, borderRadius: 14, fontSize: type.body },
  link: { alignItems: 'center', justifyContent: 'center', minHeight: 46, paddingHorizontal: 4 },
  bold: { color: c.accent, fontWeight: '700', fontSize: type.body },
  error: { color: c.danger, fontSize: type.caption },
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: c.border,
    backgroundColor: c.surface, justifyContent: 'center' },
  chipText: { fontSize: type.caption, fontWeight: '600', color: c.accent },
  shade: { flex: 1, backgroundColor: 'rgba(13,19,41,.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: c.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingBottom: 40, maxHeight: '80%' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 52, paddingHorizontal: 8, borderRadius: 12 },
  track: { height: 8, borderRadius: 4, backgroundColor: c.accentSoft, overflow: 'hidden' },
})
