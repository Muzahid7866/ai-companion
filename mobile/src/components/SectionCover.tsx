import React from 'react'
import { ImageBackground, StyleSheet, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { colors as c, type } from '../theme/tokens'

type Props = { title: string; detail?: string; icon: 'target' | 'bookmark' | 'user' }

export function SectionCover({ title, detail, icon }: Props) {
  return <ImageBackground source={require('../../assets/alpine.png')} accessible={false} style={s.cover}>
    <View style={s.row}>
      <View style={s.copy}>
        <Text accessibilityRole="header" style={s.title}>{title}</Text>
        {!!detail && <Text style={s.detail}>{detail}</Text>}
      </View>
      <View style={s.tile} accessible={false}><Feather name={icon} size={22} color="white" /></View>
    </View>
  </ImageBackground>
}

const s = StyleSheet.create({
  cover: { borderRadius: 24, backgroundColor: c.navy, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16, minHeight: 116, backgroundColor: 'rgba(9,14,35,.49)' },
  copy: { flex: 1, gap: 4 },
  title: { fontSize: type.heading, fontWeight: '700', letterSpacing: -1, color: c.white },
  detail: { fontSize: type.caption, lineHeight: 19, color: '#F1F4FF' },
  tile: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,.25)' },
})
