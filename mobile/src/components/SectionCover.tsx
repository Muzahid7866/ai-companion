import React from 'react'
import { ImageBackground, StyleSheet, View } from 'react-native'
import { Text } from './Text'
import { colors as c, type } from '../theme/tokens'
import { photos, type Photo } from '../theme/photos'
import { Icon3D, Rise } from './Motion'

/** A feature's photo with its 3D object floating in front. Both share one name. */
export function SectionCover({ title, detail, photo }: { title: string; detail?: string; photo: Photo }) {
  return <Rise><ImageBackground source={photos[photo]} resizeMode="cover" accessible={false} style={s.cover}>
    <View style={s.row}>
      <View style={s.copy}>
        <Text accessibilityRole="header" style={s.title}>{title}</Text>
        {!!detail && <Text style={s.detail}>{detail}</Text>}
      </View>
      <Icon3D name={photo} size={96} float />
    </View>
  </ImageBackground></Rise>
}

const s = StyleSheet.create({
  cover: { borderRadius: 24, backgroundColor: c.navy, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16, minHeight: 132, backgroundColor: c.coverShade },
  copy: { flex: 1, gap: 4 },
  title: { fontSize: type.heading, fontWeight: '700', letterSpacing: -.2, color: c.white },
  detail: { fontSize: type.caption, lineHeight: 19, color: c.white },
})
