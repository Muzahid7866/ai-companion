import React, { useEffect, useRef, useState } from 'react'
import { SectionCover } from './SectionCover'
import { Icon3D } from './Motion'
import { Alert, AppState, Linking, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { Text } from './Text'
import { clockText, playbackPosition } from '../services/playback'
import { SafeAreaView } from 'react-native-safe-area-context'
import { File } from 'expo-file-system'
import { RecordingPresets, requestRecordingPermissionsAsync, useAudioPlayer,
  useAudioPlayerStatus, useAudioRecorder, setAudioModeAsync } from 'expo-audio'
import type { Turn } from '../types/contract'
import { colors as c, type } from '../theme/tokens'
import { Action } from './Action'
import Feather from '@expo/vector-icons/Feather'

type Reply = Turn & { audioBase64: string }
type Props = {
  recipient: string
  fixture: boolean
  note?: string
  goal?: string
  close: () => void
  /** The AI notice. False means keep the clip and send nothing. */
  agree: () => Promise<boolean>
  send: (file: { bytes: () => Promise<Uint8Array>; name: string; type: 'audio/mp4' }) => Promise<Reply>
}
const options = { ...RecordingPresets.HIGH_QUALITY, directory: 'cache' as const, maxFileSize: 5242880 }

function Playback({ source, label }: { source: string; label: string }) {
  const player = useAudioPlayer(source)
  const status = useAudioPlayerStatus(player)
  const [failed, setFailed] = useState(false)
  const position = playbackPosition(status.currentTime, status.duration)
  async function seek(seconds: number) {
    setFailed(false)
    try { await player.seekTo(seconds) } catch { setFailed(true) }
  }
  async function toggle() {
    setFailed(false)
    try {
      if (status.playing) return player.pause()
      if (status.didJustFinish || status.currentTime >= status.duration) await player.seekTo(0)
      player.play()
    } catch { setFailed(true) }
  }
  return <>
    <View style={s.track} accessibilityRole="progressbar" accessible accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: position.percent }}>
      <View style={{ height: 5, backgroundColor: c.accent, width: `${position.percent}%` }} />
    </View>
    <View style={s.times}>
      <Text style={s.time}>{clockText(position.elapsed)}</Text>
      <Text style={s.time}>{position.total ? clockText(position.total) : '–:––'}</Text>
    </View>
    <View style={s.transport}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back five seconds" disabled={!position.elapsed}
        onPress={() => void seek(position.back)} style={s.skip}>
        <Feather name="rotate-ccw" size={18} color={position.elapsed ? c.accent : c.muted} />
        <Text style={s.time}>5s</Text>
      </Pressable>
      <View style={{ flex: 1 }}>
        <Action secondary label={(status.playing ? 'Pause ' : 'Play ') + label} onPress={toggle} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Forward five seconds"
        disabled={position.elapsed >= position.total} onPress={() => void seek(position.forward)} style={s.skip}>
        <Feather name="rotate-cw" size={18} color={position.elapsed < position.total ? c.accent : c.muted} />
        <Text style={s.time}>5s</Text>
      </Pressable>
    </View>
    {(failed || status.playbackState === 'error') && <Text style={s.error}>Audio unavailable.</Text>}
  </>
}

export function Voice({ send, agree, fixture, note, goal, close, recipient }: Props) {
  const [phase, setPhase] = useState<'idle' | 'starting' | 'recording' | 'ready' | 'sending'>('idle')
  const [error, setError] = useState('')
  const [seconds, setSeconds] = useState(0)
  const [permissionDenied, setPermissionDenied] = useState(false)
  const [reply, setReply] = useState<Reply>()
  const clip = useRef<string | null>(null)
  const alive = useRef(true)
  const locked = useRef(false)
  function discard() {
    const uri = clip.current
    if (uri) {
      try {
        const file = new File(uri)
        if (file.exists) file.delete()
        clip.current = null
      } catch {
        setError('Could not remove the temporary recording. Clear the app cache.')
        return false
      }
    }
    return true
  }
  const recorder = useAudioRecorder(options, event => {
    if (!event.isFinished || !alive.current) return
    if (event.url) clip.current = event.url
    if (event.hasError || !event.url) {
      discard()
      setError('Recording stopped. Try a shorter clip.')
      setPhase('idle')
    } else setPhase('ready')
    void setAudioModeAsync({ allowsRecording: false }).catch(() => {})
  })
  useEffect(() => {
    alive.current = true
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active' && recorder.isRecording) void recorder.stop().catch(discard)
    })
    return () => {
      alive.current = false
      sub.remove()
      try {
        if (recorder.isRecording) void recorder.stop().finally(discard).catch(() => {})
        else discard()
      } catch { discard() }
      void setAudioModeAsync({ allowsRecording: false }).catch(() => {})
    }
  }, [recorder])
  useEffect(() => {
    if (phase !== 'recording') return
    const timer = setInterval(() => setSeconds(Math.floor(recorder.getStatus().durationMillis / 1000)), 250)
    return () => clearInterval(timer)
  }, [phase, recorder])

  async function start() {
    if (locked.current) return
    const original = phase === 'ready' ? clip.current : null
    const replacing = !!original
    let prepared = false
    let recording = false
    locked.current = true
    setPhase('starting')
    setError('')
    setPermissionDenied(false)
    try {
      if (!(await requestRecordingPermissionsAsync()).granted) {
        setPermissionDenied(true)
        setError('Microphone access is off. Enable it in Settings or send text instead.')
        setPhase(replacing ? 'ready' : 'idle')
        return
      }
      if (!alive.current) return
      if (AppState.currentState !== 'active') {
        setPhase(replacing ? 'ready' : 'idle')
        return
      }
      if (!discard()) {
        setPhase(replacing ? 'ready' : 'idle')
        return
      }
      setSeconds(0)
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })
      prepared = true
      await recorder.prepareToRecordAsync()
      clip.current = recorder.uri
      if (!alive.current || AppState.currentState !== 'active') {
        discard()
        if (alive.current) setPhase('idle')
        return
      }
      recorder.record({ forDuration: 29.8 })
      recording = true
      setPhase('recording')
    } catch {
      const preserved = replacing && original === clip.current && !prepared
      if (!preserved) discard()
      setError('Couldn’t start recording. Check microphone access.')
      setPhase(preserved ? 'ready' : 'idle')
    } finally {
      if (prepared && !recording) await setAudioModeAsync({ allowsRecording: false }).catch(() => {})
      locked.current = false
    }
  }
  async function upload() {
    if (!clip.current || locked.current) return
    locked.current = true
    if (!await agree() || !alive.current || !clip.current) {
      locked.current = false
      return
    }
    setPhase('sending')
    setError('')
    try {
      const file = new File(clip.current)
      if (!file.size || file.size > 5242880) {
        setError('Record a shorter clip, up to 5 MiB.')
        return
      }
      setReply(await send({ bytes: () => file.bytes(), name: 'voice.m4a', type: 'audio/mp4' }))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Voice request failed.')
    } finally {
      discard()
      setPhase('idle')
      locked.current = false
    }
  }
  const hasRecording = phase === 'recording' || phase === 'ready'
  function leave() {
    if (locked.current) return
    if (!hasRecording) return close()
    Alert.alert('Discard recording?', 'This voice note hasn’t been sent.', [
      { text: 'Keep', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: close },
    ])
  }
  return <Modal visible animationType="slide" onRequestClose={leave}>
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
    <ScrollView contentContainerStyle={s.page}>
    <SectionCover title="Voice note" photo="voice" />
    <View style={s.recipient}>
      <Feather name="send" color={c.accent} size={17} />
      <Text style={s.label}>To {recipient}</Text>
    </View>
    <Text style={s.body}>{fixture ? 'Local demo. The transcript and spoken reply are fixed samples. Your words are not transcribed.'
      : 'Sending shares audio, recent chat and any attached note or goal with speech and AI providers. The transcript and reply stay in chat.'}</Text>
    {reply ? <View style={s.card}>
      <Text style={s.label}>Transcript</Text>
      <Text selectable style={s.body}>{reply.user.text}</Text>
      <Text style={s.label}>Reply</Text>
      <Text selectable style={s.body}>{reply.assistant.text}</Text>
      {reply.audioBase64 ? <Playback source={'data:audio/mpeg;base64,' + reply.audioBase64} label="reply" />
        : <Text style={s.body} accessibilityLiveRegion="polite">Audio is unavailable. Your reply is saved in chat.</Text>}
    </View> : <View style={s.card}>
      {note && <Text numberOfLines={3} style={s.body}>Attached note · {note}</Text>}
      {goal && <Text numberOfLines={2} style={s.body}>Attached goal · {goal}</Text>}
      <View style={s.recorder}>
        <View style={[s.symbol, phase === 'recording' && { backgroundColor: c.dangerSoft }]}>
          {phase === 'ready' ? <Feather name="check" size={44} color={c.accent} /> : <Icon3D name="voice" size={92} float={phase === 'recording'} />}
        </View>
        {phase === 'recording' && <Text style={s.timer}>00:{String(seconds).padStart(2, '0')}</Text>}
        <Text style={s.label}>{phase === 'recording' ? 'Recording' : phase === 'starting' ? 'Preparing microphone' :
          phase === 'sending' ? 'Sending…' : phase === 'ready' ? 'Recording ready' : 'Up to 30 seconds · 5 MiB'}</Text>
      </View>
      {phase === 'recording' && <View style={s.track}>
        <View style={{ backgroundColor: c.accent, height: 6, width: (Math.min(seconds, 30) / 30 * 100 + '%') as `${number}%` }} />
      </View>}
      {phase === 'ready' && clip.current && <Playback source={clip.current} label="recording" />}
      {phase === 'recording' ? <Action label="Stop recording" danger onPress={() =>
        recorder.stop().catch(() => { discard(); setPhase('idle'); setError('Please record again.') })} />
        : phase === 'ready' || phase === 'sending' ?
          <Action label="Send voice note" loading={phase === 'sending'} onPress={upload} /> :
          <Action label="Record" loading={phase === 'starting'} onPress={start} />}
      {phase === 'ready' && <Action secondary label="Record again" onPress={() =>
        Alert.alert('Replace recording?', 'Discard this unsent clip and start a new recording?', [
          { text: 'Keep clip', style: 'cancel' },
          { text: 'Record again', style: 'destructive', onPress: () => void start() },
        ])} />}
    </View>}
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    {permissionDenied && <Action secondary label="Open app settings" onPress={() => {
      void Linking.openSettings().catch(() => setError('Open Android Settings, then Apps → Companion → Permissions → Microphone.'))
    }} />}
    <Action secondary label={hasRecording ? 'Discard and return' : 'Back to chat'}
      disabled={phase === 'sending' || phase === 'starting'} onPress={leave} />
    </ScrollView>
    </SafeAreaView>
  </Modal>
}
const s = StyleSheet.create({
  transport: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -8 },
  time: { fontSize: type.caption, color: c.muted, fontVariant: ['tabular-nums'] },
  skip: { width: 46, minHeight: 48, justifyContent: 'center', alignItems: 'center', gap: 4 },
  recipient: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  recorder: { alignItems: 'center', gap: 16, paddingVertical: 16 },
  symbol: { width: 124, height: 124, borderRadius: 62, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  timer: { color: c.ink, fontVariant: ['tabular-nums'], fontSize: type.display, fontWeight: '600' },
  track: { backgroundColor: c.accentSoft, borderRadius: 3, overflow: 'hidden' },
  page: { padding: 16, gap: 16 },
  body: { color: c.muted, fontSize: type.body, lineHeight: 24 },
  card: { backgroundColor: c.surface, padding: 16, gap: 16, borderRadius: 24 },
  label: { color: c.accent, fontSize: type.body, fontWeight: '600' },
  error: { color: c.danger, fontSize: type.body },
})
