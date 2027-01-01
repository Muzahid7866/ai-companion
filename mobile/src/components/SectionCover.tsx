import React from 'react'
import { ImageBackground, StyleSheet, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { colors as c, type } from '../theme/tokens'
import { photos, type Photo } from '../theme/photos'
import type { Icon } from './ui'

type Props = { title: string; detail?: string; icon: Icon; photo: Photo }

export function SectionCover({ title, detail, icon, photo }: Props) {
  return <ImageBackground source={photos[photo]} resizeMode="cover" accessible={false} style={s.cover}>
    <View style={s.row}>
      <View style={s.copy}>
        <Text accessibilityRole="header" style={s.title}>{title}</Text>
        {!!detail && <Text style={s.detail}>{detail}</Text>}
      </View>
      <View style={s.tile} accessible={false}><Feather name={icon} size={22} color={c.white} /></View>
    </View>
  </ImageBackground>
}

const s = StyleSheet.create({
  cover: { borderRadius: 24, backgroundColor: c.navy, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16, minHeight: 116, backgroundColor: c.coverShade },
  copy: { flex: 1, gap: 4 },
  title: { fontSize: type.heading, fontWeight: '700', letterSpacing: -1, color: c.white },
  detail: { fontSize: type.caption, lineHeight: 19, color: c.white },
  tile: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.glass, borderWidth: 1, borderColor: c.glassEdge },
})
