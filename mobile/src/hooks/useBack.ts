import { useEffect, useRef } from 'react'
import { BackHandler } from 'react-native'

// Subscribe only while a nested view is open, so it handles Back first.
export function useBack(open: boolean, close: () => void) {
  const latest = useRef(close)
  latest.current = close
  useEffect(() => {
    if (!open) return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      latest.current()
      return true
    })
    return () => sub.remove()
  }, [open])
}
