import React from 'react'
import { ActivityIndicator, StyleSheet } from 'react-native'
import { Text } from './Text'
import { Tilt } from './Motion'
import { colors, type } from '../theme/tokens'

type Props = {
  label: string
  onPress: () => void
  secondary?: boolean
  danger?: boolean
  disabled?: boolean
  loading?: boolean
}

export function Action({ label, onPress, secondary, danger, disabled, loading }: Props) {
  const inactive = !!(disabled || loading)
  const color = secondary ? colors.accent : colors.white
  return <Tilt max={6} rest={inactive ? .7 : 1} accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled: inactive, busy: loading }} disabled={inactive} onPress={onPress}
    style={[s.button, secondary && s.secondary, danger && s.danger]}>
    {loading ? <ActivityIndicator color={color} /> : <Text style={[s.label, { color }]}>{label}</Text>}
  </Tilt>
}
const s = StyleSheet.create({
  button: { minHeight: 50, alignItems: 'center', justifyContent: 'center', padding: 16,
    borderRadius: 14, backgroundColor: colors.accent,
    borderBottomWidth: 4, borderBottomColor: colors.accentEdge },
  secondary: { backgroundColor: colors.accentSoft, borderBottomColor: colors.softEdge },
  danger: { backgroundColor: colors.danger, borderBottomColor: colors.dangerEdge },
  label: { fontWeight: '600', fontSize: type.body },
})
