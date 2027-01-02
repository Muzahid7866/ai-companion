import React, { useEffect, useRef, useState } from 'react'
import { Animated, Pressable, StyleSheet, View } from 'react-native'
import { Text } from './Text'
import Feather from '@expo/vector-icons/Feather'
import { dayDate, dayName, shiftDay } from '../services/moods'
import { days, duration, weekActivity } from '../services/habits'
import { colors as c, type } from '../theme/tokens'
import type { FocusSummary, Habit } from '../types/contract'
import { ui } from './ui'

export function ActivityWeek({ habits, focus, motion }: { habits: Habit[]; focus: FocusSummary; motion: boolean }) {
  const [index, select] = useState(6)
  const reveal = useRef(new Animated.Value(1)).current
  useEffect(() => {
    if (!motion) { reveal.setValue(1); return }
    reveal.setValue(0)
    const animation = Animated.timing(reveal, { toValue: 1, duration: 180, useNativeDriver: true })
    animation.start()
    return () => animation.stop()
  }, [index, motion, reveal])
  const week = weekActivity(habits, focus.week)
  const peak = Math.max(1, ...focus.week)
  const selected = week[index]
  const date = (i: number) => shiftDay(focus.day, i - 6)
  return <View style={ui.card}>
    <View style={ui.between}>
      <Text accessibilityRole="header" style={s.title}>Focus by day</Text>
      <Text style={ui.caption}>Last 7 days</Text>
    </View>
    <View style={s.chart}>
      {week.map(({ minutes, completed }, i) => {
        const day = date(i)
        const active = i === index
        return <Pressable key={day} accessibilityRole="button" accessibilityState={{ selected: active }}
          accessibilityLabel={dayName(day, focus.day) + ', ' + duration(minutes) + ' focus, habits done ' + completed}
          onPress={() => select(i)} style={({ pressed }) => [s.column, active && s.active, pressed && { opacity: .7 }]}>
          <Text style={[s.day, active && s.white]}>{dayDate(day).toLocaleDateString('en-US', { weekday: 'short' })}</Text>
          <Text style={[s.number, active && s.white]}>{dayDate(day).getDate()}</Text>
          <View style={s.track}>
            <View style={[s.fill, { height: minutes ? Math.max(4, minutes / peak * 48) : 0 },
              active && { backgroundColor: c.white }]} />
          </View>
        </Pressable>
      })}
    </View>
    <Animated.View accessibilityLiveRegion="polite" style={[s.detail, {
      opacity: reveal.interpolate({ inputRange: [0, 1], outputRange: [.55, 1] }),
      transform: [{ translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [5, 0] }) }],
    }]}>
      <Text style={s.label}>{dayName(date(index), focus.day)}</Text>
      <View style={s.metric}>
        <Feather name="clock" color={c.accent} size={16} />
        <Text style={ui.label}>{duration(selected.minutes)} focus</Text>
      </View>
      <View style={s.metric}>
        <Feather name="check-circle" color={c.done} size={16} />
        <Text style={ui.label}>{selected.completed === 1 ? '1 habit done' : selected.completed + ' habits done'}</Text>
      </View>
    </Animated.View>
    <Text style={ui.caption}>{focus.totalSessions
      ? 'All-time focus · ' + duration(focus.totalMinutes) + ' in ' + focus.totalSessions +
        (focus.totalSessions === 1 ? ' session' : ' sessions') +
        (focus.streak > 1 ? ' · ' + days(focus.streak) + ' in a row' : '')
      : 'Finish a focus timer on Home to see your focus time here.'}</Text>
  </View>
}

const s = StyleSheet.create({
  title: { fontSize: type.body, fontWeight: '700', color: c.ink, letterSpacing: -.2 },
  chart: { flexDirection: 'row', gap: 4, flexWrap: 'wrap' },
  column: { flexGrow: 1, flexBasis: 30, minWidth: 30, alignItems: 'center', gap: 4, paddingVertical: 8, borderRadius: 16, backgroundColor: c.background },
  active: { backgroundColor: c.navy },
  day: { color: c.muted, fontSize: type.caption, fontWeight: '500' },
  number: { color: c.ink, fontSize: type.body, fontWeight: '700' },
  white: { color: c.white },
  track: { marginTop: 8, height: 48, width: 10, backgroundColor: 'rgba(120,136,164,.24)', borderRadius: 6, justifyContent: 'flex-end' },
  fill: { backgroundColor: c.accent, borderRadius: 6 },
  detail: { ...ui.between, backgroundColor: c.background, borderRadius: 15, padding: 12, gap: 8 },
  label: { width: '100%', color: c.accent, fontWeight: '700', fontSize: type.caption },
  metric: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
})
