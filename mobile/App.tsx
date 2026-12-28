import React, { useState } from 'react'
import { ActivityIndicator, View, Text, StyleSheet, Pressable, StatusBar, useWindowDimensions } from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import type { Persona } from './src/types/contract'
import { Workspace, type Tab } from './src/screens/Workspace'
import { colors } from './src/theme/tokens'
import { Action } from './src/components/Action'
import { Profile, Welcome } from './src/screens/Account'
import { useSession, type Account } from './src/hooks/useSession'

const tabs: Tab[] = ['Home', 'Chat', 'Memory', 'Profile']

function SignedIn({ account }: { account: Account }) {
  const [tab, setTab] = useState<Tab>('Home')
  const [persona, choose] = useState<Persona>('companion')
  return <>
    <View style={s.content}>
      {tab === 'Profile' ? <Profile account={account} /> :
        <Workspace tab={tab} navigate={setTab} persona={persona} choose={choose} api={account.api!} fixture={account.fixture} />}
    </View>
    <View style={s.nav}>{tabs.map(t => <Pressable accessibilityRole="tab"
      accessibilityState={{ selected: t === tab, disabled: account.busy }}
      disabled={account.busy} key={t} onPress={() => { account.resetError(); setTab(t) }}
      style={[s.tab, t === tab && s.active]}>
      <Text style={[s.navText, t === tab && s.activeText]}>{t}</Text>
    </Pressable>)}</View>
  </>
}

export default function App() {
  const account = useSession()
  const { width } = useWindowDimensions()
  return <SafeAreaProvider><SafeAreaView style={s.safe}><StatusBar barStyle="dark-content" />
    <View style={[s.container, width > 560 && { maxWidth: 480, alignSelf: 'center', width: '100%' }]}>
      <View style={s.header}>
        <View style={s.mark}><Text style={s.monogram}>c.</Text></View>
        <Text style={s.brand}>companion.</Text>
        <Text style={s.stage}>DEV</Text>
      </View>
      {account.fixture && <Text style={s.notice}>Development fixture · Fictional data only</Text>}
      {!account.configured ? <Text style={s.notice}>Set EXPO_PUBLIC_API_BASE_URL to a local or HTTPS origin without /v1.</Text>
        : account.blocked ? <View style={{ padding: 24, gap: 16 }}>
          <Text style={s.navText}>Secure storage is unavailable. Clear the local session before continuing.</Text>
          <Action label="Clear local session" loading={account.busy} onPress={account.resetStorage} />
        </View>
        : account.expiresAt ? <SignedIn account={account} />
        : !account.ready ? <ActivityIndicator style={s.content} color={colors.accent} />
        : <Welcome account={account} />}
    </View>
  </SafeAreaView></SafeAreaProvider>
}
const s=StyleSheet.create({notice:{padding:12,textAlign:'center',color:colors.accent,backgroundColor:colors.accentSoft,fontWeight:'600'},safe:{flex:1,backgroundColor:colors.background},container:{flex:1},header:{flexDirection:'row',alignItems:'center',paddingHorizontal:20,paddingVertical:14,gap:10,borderBottomColor:colors.border,borderBottomWidth:1},mark:{height:35,width:35,borderRadius:12,backgroundColor:colors.accent,justifyContent:'center',alignItems:'center'},monogram:{color:colors.white,fontSize:23,fontWeight:'700'},brand:{flex:1,fontSize:21,fontWeight:'700',color:colors.ink,letterSpacing:-.8},stage:{fontSize:11,letterSpacing:1,fontWeight:'700',color:colors.accent},content:{flex:1},nav:{flexDirection:'row',backgroundColor:colors.surface,padding:8,gap:4,borderTopColor:colors.border,borderTopWidth:1},tab:{flex:1,minHeight:48,justifyContent:'center',alignItems:'center',borderRadius:12},active:{backgroundColor:colors.accentSoft},navText:{fontSize:13,color:colors.muted},activeText:{color:colors.accent,fontWeight:'700'}});
