import React from 'react';
import {View,Text,StyleSheet,ScrollView,Pressable} from 'react-native';
import {colors,space} from '../theme/tokens';
import {Action} from '../components/Action';
export type Tab='Home'|'Chat'|'Memory'|'Profile';
const details:Record<Exclude<Tab,'Home'>,{heading:string;body:string;tag:string}> = {
 Chat:{heading:'A conversation, just for you.',body:'Pick Companion or Career Coach. Message history and the chat interface will be implemented in the next milestone.',tag:'01 / CHAT'},
 Memory:{heading:'Keep the little things.',body:'Save, find and delete only the notes you choose to keep. Memory storage and search are planned for the next milestone.',tag:'02 / MEMORY'},
 Profile:{heading:'Make it yours.',body:'Account, sign-in, privacy controls and preferences will live here. No real account or personal data is collected in this starter.',tag:'03 / ACCOUNT'}
};
export function Workspace({tab,navigate}:{tab:Tab;navigate:(tab:Tab)=>void}){
 if(tab!=='Home'){const d=details[tab];return <ScrollView contentContainerStyle={s.page}><Text style={s.tag}>{d.tag}</Text><Text style={s.h1}>{d.heading}</Text><Text style={s.body}>{d.body}</Text><View style={s.card}><Text style={s.cardTitle}>Feature workspace</Text><Text style={s.body}>Implementation pending · native layout ready</Text></View><Action label="Back to home" secondary onPress={()=>navigate('Home')}/></ScrollView>}
 return <ScrollView contentContainerStyle={s.page}>
 <Text style={s.tag}>YOUR SPACE</Text><Text style={s.h1}>Good to have you here.</Text><Text style={s.body}>A little space for your thoughts, plans and everyday life.</Text>
 <View style={s.hero}><Text style={s.heroTag}>COMPANION</Text><Text style={s.heroTitle}>How's your day going?</Text><Text style={s.heroBody}>Start a conversation at your own pace.</Text><Action label="Open chat" secondary onPress={()=>navigate('Chat')}/></View>
 <Text style={s.section}>Your tools</Text>
 <Pressable accessibilityRole="button" onPress={()=>navigate('Memory')} style={s.card}><Text style={s.cardTitle}>Saved memories  ›</Text><Text style={s.body}>Remember what matters.</Text></Pressable>
 <Pressable accessibilityRole="button" onPress={()=>navigate('Chat')} style={s.card}><Text style={s.cardTitle}>Career coach  ›</Text><Text style={s.body}>Think through your next step.</Text></Pressable>
 <Text style={s.foot}>Development preview · no live AI or real accounts</Text>
 </ScrollView>
}
const s=StyleSheet.create({page:{padding:space.md,gap:16,paddingBottom:30},tag:{fontSize:12,fontWeight:'700',letterSpacing:2,color:colors.accent},h1:{fontSize:36,lineHeight:42,fontWeight:'700',color:colors.ink,letterSpacing:-1.1},body:{fontSize:16,lineHeight:24,color:colors.muted},hero:{padding:24,gap:14,borderRadius:24,backgroundColor:colors.accent},heroTag:{fontSize:11,letterSpacing:2,fontWeight:'700',color:'#DCE9DF'},heroTitle:{fontSize:29,lineHeight:34,fontWeight:'700',color:colors.white},heroBody:{color:'#E2EDE4',fontSize:16,lineHeight:23},section:{fontSize:20,fontWeight:'700',color:colors.ink,marginTop:8},card:{backgroundColor:colors.surface,borderColor:colors.border,borderWidth:1,borderRadius:18,padding:18,gap:6},cardTitle:{fontSize:18,fontWeight:'600',color:colors.ink},foot:{fontSize:12,color:colors.muted,textAlign:'center',marginTop:6}});
