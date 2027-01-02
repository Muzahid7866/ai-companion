import React from 'react'
import { Platform, StyleSheet, Text as NativeText, TextInput as NativeInput, type TextInputProps, type TextProps } from 'react-native'
import { colors } from '../theme/tokens'

// The Android build bundles Figtree with its weights, see app.json. The web preview uses the system font.
export const font = Platform.select({ android: 'Figtree', default: undefined })

/** Use these in place of the React Native ones, so every screen shares one typeface. */
export function Text({ style, ...props }: TextProps) {
  return <NativeText {...props} style={[s.font, style]} />
}

export function TextInput({ style, ...props }: TextInputProps & { ref?: React.Ref<NativeInput> }) {
  return <NativeInput cursorColor={colors.accent} selectionHandleColor={colors.accent} {...props} style={[s.font, style]} />
}

const s = StyleSheet.create({ font: { fontFamily: font } })
