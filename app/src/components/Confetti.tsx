import { useEffect, useMemo, useRef } from 'react'
import { Animated, Easing, Platform, useWindowDimensions, View } from 'react-native'

const COLORS = ['#FF8A1F', '#FFC83D', '#36C26E', '#3FA9F5', '#FF6FAE', '#9B6BFF', '#FF4D4F']

export default function Confetti({ count = 70 }: { count?: number }) {
  const { width, height } = useWindowDimensions()
  const t = useRef(new Animated.Value(0)).current
  const bits = useMemo(
    () =>
      Array.from({ length: count }, () => ({
        x: Math.random() * width,
        drift: (Math.random() - 0.5) * 160,
        delay: Math.random() * 0.25,
        spin: (Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 720),
        w: 7 + Math.random() * 7,
        h: 10 + Math.random() * 10,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        round: Math.random() > 0.7
      })),
    [count, width]
  )

  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 2600, easing: Easing.out(Easing.quad), useNativeDriver: Platform.OS !== 'web' }).start()
  }, [t])

  return (
    <View pointerEvents='none' style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, overflow: 'hidden' }}>
      {bits.map((b, i) => {
        const p = t.interpolate({ inputRange: [0, b.delay, 1], outputRange: [0, 0, 1], extrapolate: 'clamp' })
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              left: b.x,
              top: -30,
              width: b.w,
              height: b.round ? b.w : b.h,
              borderRadius: b.round ? b.w : 2,
              backgroundColor: b.color,
              opacity: p.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 1, 0] }),
              transform: [{ translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, height + 60] }) }, { translateX: p.interpolate({ inputRange: [0, 1], outputRange: [0, b.drift] }) }, { rotate: p.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${b.spin}deg`] }) }]
            }}
          />
        )
      })}
    </View>
  )
}
