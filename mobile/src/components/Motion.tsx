import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import {
  AccessibilityInfo, Animated, Easing, Pressable, View,
  type GestureResponderEvent, type PressableProps, type StyleProp, type ViewStyle,
} from 'react-native'
import { icons3d, type Object3D } from '../theme/icons3d'
import { logoAngles, logoFrames } from '../theme/logo3d'

// Everything here moves only transforms and opacity on the native driver, so typing and
// scrolling stay smooth, and nothing moves when the phone asks for reduced motion.
const Motion = createContext(false)
export const useMotion = () => useContext(Motion)

export function MotionProvider({ children }: { children: React.ReactNode }) {
  const [motion, setMotion] = useState(false)
  useEffect(() => {
    let pending = true
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', reduced => {
      pending = false
      setMotion(!reduced)
    })
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced => { if (pending) setMotion(!reduced) }).catch(() => {})
    return () => { pending = false; subscription.remove() }
  }, [])
  return <Motion.Provider value={motion}>{children}</Motion.Provider>
}

// One smooth wave from a linear 0–1 clock, so a loop never has to return to JavaScript.
const steps = Array.from({ length: 25 }, (_, i) => i / 24)
const wave = steps.map(t => Math.sin(t * 2 * Math.PI))

/** Swings between -1 and 1 for about 25 seconds, then rests at 0 to save battery. Opening the screen starts it again. */
function useWave(duration: number, active: boolean) {
  const clock = useRef(new Animated.Value(0)).current
  const swing = useRef(clock.interpolate({ inputRange: steps, outputRange: wave })).current
  useEffect(() => {
    if (!active) return
    const loop = Animated.loop(Animated.timing(clock, {
      toValue: 1, duration, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    }), { iterations: Math.round(25000 / duration) })
    loop.start()
    return () => { loop.stop(); clock.setValue(0) }
  }, [active, clock, duration])
  return swing
}

/** A rendered 3D object. The text beside it says what it is, so screen readers skip it. */
export function Icon3D({ name, size = 48, float }: { name: Object3D; size?: number; float?: boolean }) {
  const moving = useMotion() && !!float
  const swing = useWave(3600, moving)
  const lift = swing.interpolate({ inputRange: [-1, 1], outputRange: [size * .05, -size * .05] })
  const turn = swing.interpolate({ inputRange: [-1, 1], outputRange: ['-9deg', '9deg'] })
  const lean = swing.interpolate({ inputRange: [-1, 1], outputRange: ['-2deg', '2deg'] })
  return <Animated.Image source={icons3d[name]} fadeDuration={0} resizeMode="contain" accessible={false}
    importantForAccessibility="no" style={[{ width: size, height: size },
      moving && { transform: [{ perspective: 500 }, { translateY: lift }, { rotateY: turn }, { rotateZ: lean }] }]} />
}

const front = logoAngles.indexOf(-12)
const swayFrames = logoFrames.slice(0, 17)

/** The real 3D logo, played from rendered frames. spin adds one full turn before it settles. */
export function Logo3D({ size, spin, onReady }: { size: number; spin?: boolean; onReady?: () => void }) {
  const motion = useMotion()
  const swing = useWave(5200, motion)
  const turn = useRef(new Animated.Value(spin ? 324 : 0)).current
  const angle = useRef(Animated.add(turn, Animated.multiply(swing, 22))).current
  const frames = spin ? logoFrames : swayFrames
  const loaded = useRef(0)
  const begun = useRef(false)
  const begin = () => {
    if (begun.current) return
    begun.current = true
    onReady?.()
    if (spin) Animated.timing(turn, { toValue: 0, duration: 1500, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start()
  }
  useEffect(() => {
    if (!motion) return
    // Never wait on a slow image decode.
    const late = setTimeout(begin, 900)
    return () => clearTimeout(late)
  }, [motion])
  const box = { width: size, height: size }
  if (!motion) return <Animated.Image source={logoFrames[front]} fadeDuration={0} accessible={false} style={box} />
  return <View style={box} accessible={false} importantForAccessibility="no-hide-descendants">
    {frames.map((source, i) => {
      const at = logoAngles[i], before = logoAngles[i - 1], after = i + 1 < frames.length ? logoAngles[i + 1] : undefined
      // Each frame fades in over the one before it, then leaves once the next covers it.
      const inputRange = [...(before === undefined ? [] : [before]), at, ...(after === undefined ? [] : [after, after + .01])]
      const outputRange = [...(before === undefined ? [] : [0]), 1, ...(after === undefined ? [] : [1, 0])]
      return <Animated.Image key={i} source={source} fadeDuration={0} onLoad={() => { if (++loaded.current === frames.length) begin() }}
        style={[box, { position: 'absolute', opacity: angle.interpolate({ inputRange, outputRange, extrapolate: 'clamp' }) }]} />
    })}
  </View>
}

/** Comes up from below, tipping into place. index staggers a list. */
export function Rise({ index = 0, style, children }: { index?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const motion = useMotion()
  const animate = useRef(motion).current
  const shown = useRef(new Animated.Value(animate ? 0 : 1)).current
  useEffect(() => {
    if (!animate) return
    const enter = Animated.timing(shown, { toValue: 1, duration: 460, delay: Math.min(index, 8) * 55,
      easing: Easing.out(Easing.cubic), useNativeDriver: true, isInteraction: false })
    enter.start()
    return () => enter.stop()
  }, [animate, index, shown])
  return <Animated.View style={[style, animate && { opacity: shown, transform: [{ perspective: 900 },
    { translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [34, 0] }) },
    { rotateX: shown.interpolate({ inputRange: [0, 1], outputRange: ['-16deg', '0deg'] }) },
    { scale: shown.interpolate({ inputRange: [0, 1], outputRange: [.96, 1] }) }] }]}>{children}</Animated.View>
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)
const clamp = (value: number) => Math.max(-1, Math.min(1, value))

/** A pressable that leans away from the finger like a real card, then springs back. */
export function Tilt({ style, children, onPressIn, onPressOut, max = 9, rest = 1, ...props }: Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>; children: React.ReactNode; max?: number; rest?: number
}) {
  const motion = useMotion()
  const ref = useRef<View>(null)
  const press = useRef(new Animated.Value(0)).current
  const x = useRef(new Animated.Value(0)).current
  const y = useRef(new Animated.Value(0)).current
  const spring = (toValue: number) => Animated.spring(press, {
    toValue, speed: toValue ? 40 : 16, bounciness: toValue ? 0 : 10, useNativeDriver: true, isInteraction: false }).start()
  function down(event: GestureResponderEvent) {
    const { pageX, pageY } = event.nativeEvent
    if (motion) ref.current?.measureInWindow((left, top, width, height) => {
      if (!width || !height) return
      x.setValue(clamp((pageX - left) / width * 2 - 1))
      y.setValue(clamp((pageY - top) / height * 2 - 1))
    })
    spring(1)
    onPressIn?.(event)
  }
  const degrees = (axis: Animated.Value, sign: number) => Animated.multiply(press, axis)
    .interpolate({ inputRange: [-1, 1], outputRange: [-max * sign + 'deg', max * sign + 'deg'] })
  return <AnimatedPressable {...props} ref={ref} onPressIn={down} onPressOut={event => { spring(0); onPressOut?.(event) }}
    style={[style, { opacity: press.interpolate({ inputRange: [0, 1], outputRange: [rest, rest * .88], extrapolate: 'clamp' }) },
      motion && { transform: [{ perspective: 700 }, { rotateX: degrees(y, -1) }, { rotateY: degrees(x, 1) },
        { scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, .965] }) }] }]}>{children}</AnimatedPressable>
}
