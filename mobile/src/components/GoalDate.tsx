import React, { useState } from 'react'
import { Keyboard, Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native'
import { Text } from './Text'
import Feather from '@expo/vector-icons/Feather'
import { dayDate, localDay } from '../services/moods'
import { colors as c } from '../theme/tokens'
import { Link, ui } from './ui'

export function GoalDate({ value, change, disabled }: {
  value: string; change: (date: string) => void; disabled: boolean
}) {
  const [month, setMonth] = useState<Date>()
  const { width, fontScale } = useWindowDimensions()
  const list = width < 340 || fontScale > 1.45
  const close = () => setMonth(undefined)
  const choose = (date: string) => { change(date); close() }
  const today = localDay()
  const year = month?.getFullYear() ?? 0
  const index = month?.getMonth() ?? 0
  const count = new Date(year, index + 1, 0).getDate()
  const offset = new Date(year, index, 1).getDay()
  const navigate = (direction: -1 | 1) => {
    const next = new Date(year, index + direction, 1, 12)
    const blocked = next.getFullYear() < 2000 || next.getFullYear() > 2100
    return <Pressable accessibilityRole="button" accessibilityLabel={direction < 0 ? 'Previous month' : 'Next month'}
      disabled={blocked} onPress={() => setMonth(next)} style={[ui.back, blocked && { opacity: .35 }]}>
      <Feather name={direction < 0 ? 'chevron-left' : 'chevron-right'} size={20} color={c.accent} />
    </Pressable>
  }
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel="Target date, year month day"
      accessibilityValue={{ text: value || 'No date' }} disabled={disabled} style={[ui.input, ui.row]}
      onPress={() => { Keyboard.dismiss(); setMonth(dayDate(value || today)) }}>
      <Feather name="calendar" size={18} color={c.accent} />
      <Text style={[ui.text, { flex: 1 }]}>{value ? dayDate(value).toLocaleDateString(undefined,
        { day: 'numeric', month: 'long', year: 'numeric' }) : 'Choose a date'}</Text>
      <Feather name="chevron-down" size={18} color={c.muted} />
    </Pressable>
    {month && <Modal transparent visible onRequestClose={close}>
      <View style={[ui.shade, { justifyContent: 'center', alignItems: 'center' }]}>
        <View style={[ui.card, { width: '98%', maxWidth: 420, padding: 8, maxHeight: '85%' }]}>
          <View style={ui.row}>
            {navigate(-1)}
            <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[ui.label, { flex: 1, textAlign: 'center' }]}>
              {month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
            </Text>
            {navigate(1)}
          </View>
          <ScrollView key={year + '-' + index} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {!list && ['Su','Mo','Tu','We','Th','Fr','Sa'].map(day =>
              <Text key={day} style={[ui.caption, { width: '14.28%', textAlign: 'center' }]}>{day}</Text>)}
            {!list && offset > 0 && <View style={{ width: `${offset * 14.28}%` }} />}
            {Array.from({ length: count }, (_, i) => {
              const date = new Date(year, index, i + 1, 12)
              const key = localDay(date)
              const selected = key === value
              const full = date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
              return <Pressable key={key} accessibilityRole="button" accessibilityLabel={full}
                accessibilityState={{ selected }} onPress={() => choose(key)}
                style={{ width: list ? '100%' : '14.28%', minHeight: 46, alignItems: 'center', justifyContent: 'center',
                  borderRadius: 16, backgroundColor: selected ? c.accent : key === today ? c.accentSoft : undefined }}>
                <Text style={[ui.label, selected && { color: c.white }]}>{list ? full : i + 1}</Text>
              </Pressable>
            })}
          </ScrollView>
          <View style={ui.between}>
            <Link label="Clear date" onPress={() => choose('')} />
            <Link label="Today" onPress={() => choose(today)} />
            <Link label="Cancel" onPress={close} />
          </View>
        </View>
      </View>
    </Modal>}
  </>
}
