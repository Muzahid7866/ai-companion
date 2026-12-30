import { useEffect, useState } from 'react'
import { AppState } from 'react-native'
import * as Notifications from 'expo-notifications'
import { defaultTime, scheduledTime, type ReminderTime } from '../services/reminder'

const identifier = 'daily-check-in'
const channelId = 'reminders'

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
})

export async function cancelReminder() {
  await Notifications.cancelScheduledNotificationAsync(identifier)
  await Notifications.dismissAllNotificationsAsync()
}

/** The phone's own schedule is the only record, so the switch can't disagree with it. */
export function useReminder() {
  const [time, setTime] = useState<ReminderTime | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [blocked, setBlocked] = useState(false)

  useEffect(() => {
    let active = true
    async function read() {
      try {
        const [items, permission] = await Promise.all([
          Notifications.getAllScheduledNotificationsAsync(), Notifications.getPermissionsAsync()])
        if (!active) return
        const saved = scheduledTime(items.find(item => item.identifier === identifier)?.trigger)
        setTime(saved)
        setBlocked(saved !== null && !permission.granted)
      } catch { if (active) setError('Couldn’t read the reminder.') }
      finally { if (active) setBusy(false) }
    }
    void read()
    // Permission can change in the phone's settings.
    const sub = AppState.addEventListener('change', state => { if (state === 'active') void read() })
    return () => { active = false; sub.remove() }
  }, [])

  async function change(next: ReminderTime | null) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (next === null) {
        await cancelReminder()
        setBlocked(false)
      } else {
        // Android 13+ shows its permission question only once a channel exists.
        await Notifications.setNotificationChannelAsync(channelId, {
          name: 'Daily reminder', importance: Notifications.AndroidImportance.DEFAULT })
        const { granted } = await Notifications.requestPermissionsAsync()
        setBlocked(!granted)
        if (!granted) return
        // Shown on the lock screen, so it must never carry anything personal.
        await Notifications.scheduleNotificationAsync({
          identifier,
          content: { title: 'Companion', body: 'Time for your daily check-in.' },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: Number(next), minute: 0, channelId },
        })
      }
      setTime(next)
    } catch { setError('Couldn’t change the reminder. Try again.') }
    finally { setBusy(false) }
  }

  return { time, busy, error, blocked, change, toggle: (on: boolean) => change(on ? defaultTime : null) }
}
