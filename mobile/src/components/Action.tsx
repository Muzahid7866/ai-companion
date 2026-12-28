import React from 'react';
import {Pressable,Text,StyleSheet} from 'react-native';
import {colors} from '../theme/tokens';
export function Action({label,onPress,secondary=false}:{label:string;onPress:()=>void;secondary?:boolean}){
 return <Pressable accessibilityRole="button" onPress={onPress} style={({pressed})=>[s.button,secondary&&s.secondary,pressed&&{opacity:.8}]}><Text style={[s.label,secondary&&{color:colors.accent}]}>{label}</Text></Pressable>;
}
const s=StyleSheet.create({button:{minHeight:48,alignItems:'center',justifyContent:'center',padding:14,borderRadius:14,backgroundColor:colors.accent},secondary:{backgroundColor:colors.accentSoft},label:{fontWeight:'600',fontSize:16,color:colors.white}});
