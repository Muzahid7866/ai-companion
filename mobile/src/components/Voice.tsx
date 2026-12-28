import React, { useEffect, useRef, useState } from 'react'
import { AppState, ScrollView, StyleSheet, Text, View } from 'react-native'
import { File } from 'expo-file-system'
import { RecordingPresets, requestRecordingPermissionsAsync, useAudioPlayer,
  useAudioPlayerStatus, useAudioRecorder, setAudioModeAsync } from 'expo-audio'
import type { Turn } from '../types/contract'
import { colors as c } from '../theme/tokens'
import { Action } from './Action'

type Reply = Turn & { audioBase64: string }
type Props = {
  fixture: boolean
  note?: string
  close: () => void
  send: (file: { uri: string; name: string; type: 'audio/mp4' }) => Promise<Reply>
}
const options = { ...RecordingPresets.HIGH_QUALITY, directory: 'cache' as const, maxFileSize: 5242880 }

function Playback({ reply }: { reply: Reply }) {
  const player = useAudioPlayer('data:audio/mpeg;base64,' + reply.audioBase64)
  const status = useAudioPlayerStatus(player)
  const [failed, setFailed] = useState(false)
  async function toggle() {
    try {
      if (status.playing) return player.pause()
      if (status.didJustFinish || status.currentTime >= status.duration) await player.seekTo(0)
      player.play()
    } catch { setFailed(true) }
  }
  return <View style={s.card}>
    <Text style={s.label}>Transcript</Text>
    <Text style={s.body}>{reply.user.text}</Text>
    <Text style={s.label}>Reply</Text>
    <Text style={s.body}>{reply.assistant.text}</Text>
    <Action label={status.playing ? 'Pause reply' : 'Play reply'} onPress={toggle} />
    {(failed || status.playbackState === 'error') && <Text style={s.error}>Audio unavailable. The reply is above.</Text>}
  </View>
}

export function Voice({ send, fixture, note, close }: Props) {
  const [phase, setPhase] = useState<'idle' | 'starting' | 'recording' | 'ready' | 'sending'>('idle')
  const [error, setError] = useState('')
  const [seconds, setSeconds] = useState(0)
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
      } catch { setError('Could not remove the temporary recording. Clear the app cache.') }
    }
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
    locked.current = true
    setPhase('starting')
    setError('')
    setSeconds(0)
    try {
      if (!(await requestRecordingPermissionsAsync()).granted) {
        setError('Microphone access is off. Enable it in Settings or send text instead.')
        setPhase('idle')
        return
      }
      if (!alive.current) return
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })
      await recorder.prepareToRecordAsync()
      clip.current = recorder.uri
      if (!alive.current) { discard(); return }
      recorder.record({ forDuration: 29.8 })
      setPhase('recording')
    } catch {
      discard()
      setError('Couldn’t start recording. Check microphone access.')
      setPhase('idle')
    } finally { locked.current = false }
  }
  async function upload() {
    if (!clip.current || locked.current) return
    locked.current = true
    setPhase('sending')
    setError('')
    try {
      const file = new File(clip.current)
      if (!file.size || file.size > 5242880) {
        setError('Record a shorter clip, up to 5 MiB.')
        return
      }
      setReply(await send({ uri: file.uri, name: 'voice.m4a', type: 'audio/mp4' }))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Voice request failed.')
    } finally {
      discard()
      setPhase('idle')
      locked.current = false
    }
  }
  return <ScrollView contentContainerStyle={s.page}>
    <Text style={s.title}>Voice note</Text>
    <Text style={s.body}>{fixture ? 'Local demo. The transcript and spoken reply are fixed samples. Your words are not transcribed.'
      : 'Sending shares audio, recent chat and any attached note with speech and AI providers. The transcript and reply stay in chat.'}</Text>
    {reply ? <Playback reply={reply} /> : <View style={s.card}>
      {note && <Text numberOfLines={3} style={s.body}>Attached note · {note}</Text>}
      <Text style={s.label}>{phase === 'recording' ? 'Recording · ' + seconds + ' s' :
        phase === 'ready' ? 'Recording ready' : 'Up to 30 seconds · 5 MiB'}</Text>
      {phase === 'recording' ? <Action label="Stop recording" danger onPress={() =>
        recorder.stop().catch(() => { discard(); setPhase('idle'); setError('Please record again.') })} />
        : phase === 'ready' || phase === 'sending' ?
          <Action label="Send voice note" loading={phase === 'sending'} onPress={upload} /> :
          <Action label="Record" loading={phase === 'starting'} onPress={start} />}
    </View>}
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    <Action secondary label={phase === 'ready' || phase === 'recording' ? 'Discard and return' : 'Back to chat'}
      disabled={phase === 'sending' || phase === 'starting'} onPress={close} />
  </ScrollView>
}
const s = StyleSheet.create({
  page: { padding: 22, gap: 18 },
  title: { fontSize: 30, fontWeight: '700', color: c.ink },
  body: { color: c.muted, fontSize: 16, lineHeight: 24 },
  card: { backgroundColor: c.surface, padding: 20, gap: 14, borderRadius: 22 },
  label: { color: c.accent, fontSize: 17, fontWeight: '600' },
  error: { color: c.danger, fontSize: 15 },
})
