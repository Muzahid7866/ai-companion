import React from 'react'
import { ActivityIndicator, Pressable, Text, StyleSheet } from 'react-native'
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
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled: inactive, busy: loading }} disabled={inactive} onPress={onPress}
    style={({ pressed }) => [s.button, secondary && s.secondary, danger && s.danger,
      { opacity: pressed || inactive ? 0.7 : 1 }]}>
    {loading ? <ActivityIndicator color={color} /> : <Text style={[s.label, { color }]}>{label}</Text>}
  </Pressable>
}
const s = StyleSheet.create({
  button: { minHeight: 50, alignItems: 'center', justifyContent: 'center', padding: 16,
    borderRadius: 14, backgroundColor: colors.accent },
  secondary: { backgroundColor: colors.accentSoft },
  danger: { backgroundColor: colors.danger },
  label: { fontWeight: '600', fontSize: type.body },
})
