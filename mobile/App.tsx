import React,{useState} from 'react';
import {View,Text,StyleSheet,Pressable,StatusBar,useWindowDimensions} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import {Workspace,type Tab} from './src/screens/Workspace';
import {colors} from './src/theme/tokens';
const tabs:Tab[]=['Home','Chat','Memory','Profile'];
export default function App(){
 const [tab,setTab]=useState<Tab>('Home');const {width}=useWindowDimensions();
 return <SafeAreaProvider><SafeAreaView style={s.safe}><StatusBar barStyle="dark-content"/>
 <View style={[s.container,width>560&&{maxWidth:480,alignSelf:'center',width:'100%'}]}>
 <View style={s.header}><View style={s.mark}><Text style={s.monogram}>c.</Text></View><Text style={s.brand}>companion.</Text><Text style={s.stage}>DEV</Text></View>
 <View style={s.content}><Workspace tab={tab} navigate={setTab}/></View>
 <View style={s.nav}>{tabs.map(t=><Pressable accessibilityRole="tab" accessibilityState={{selected:t===tab}} key={t} onPress={()=>setTab(t)} style={[s.tab,t===tab&&s.active]}><Text style={[s.navText,t===tab&&s.activeText]}>{t}</Text></Pressable>)}</View>
 </View></SafeAreaView></SafeAreaProvider>;
}
const s=StyleSheet.create({safe:{flex:1,backgroundColor:colors.background},container:{flex:1},header:{flexDirection:'row',alignItems:'center',paddingHorizontal:20,paddingVertical:14,gap:10,borderBottomColor:colors.border,borderBottomWidth:1},mark:{height:35,width:35,borderRadius:12,backgroundColor:colors.accent,justifyContent:'center',alignItems:'center'},monogram:{color:colors.white,fontSize:23,fontWeight:'700'},brand:{flex:1,fontSize:21,fontWeight:'700',color:colors.ink,letterSpacing:-.8},stage:{fontSize:11,letterSpacing:1,fontWeight:'700',color:colors.accent},content:{flex:1},nav:{flexDirection:'row',backgroundColor:colors.surface,padding:8,gap:4,borderTopColor:colors.border,borderTopWidth:1},tab:{flex:1,minHeight:48,justifyContent:'center',alignItems:'center',borderRadius:12},active:{backgroundColor:colors.accentSoft},navText:{fontSize:13,color:colors.muted},activeText:{color:colors.accent,fontWeight:'700'}});
