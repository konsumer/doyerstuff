import { useEffect, useRef, useState } from 'react'
import { Animated, Easing, Platform, Pressable, Text, View } from 'react-native'
import Svg, { Circle, G, Path, Rect } from 'react-native-svg'
import type { ChestPrize } from '../lib/api'
import { playBig, playCoin, playTap } from '../lib/sound'
import { C } from '../lib/theme'
import { buzz, T } from './ui'

const native = Platform.OS !== 'web'

export const RARITY: Record<ChestPrize['rarity'], { label: string; color: () => string }> = {
  common: { label: 'COMMON', color: () => C.blue },
  rare: { label: 'RARE', color: () => C.green },
  epic: { label: 'EPIC', color: () => C.purple },
  legendary: { label: 'LEGENDARY', color: () => C.flame }
}

// A treasure chest you tap to open. Wobbles to tease you until you do.
export default function Chest({ prize, big = false, open, onOpen, size = 120 }: { prize: ChestPrize; big?: boolean; open: boolean; onOpen: () => void; size?: number }) {
  const wobble = useRef(new Animated.Value(0)).current
  const lid = useRef(new Animated.Value(0)).current
  const pop = useRef(new Animated.Value(0)).current
  const spin = useRef(new Animated.Value(0)).current
  const [shown, setShown] = useState(false)

  useEffect(() => {
    if (open) return
    const loop = Animated.loop(Animated.sequence([Animated.timing(wobble, { toValue: 1, duration: 90, useNativeDriver: native }), Animated.timing(wobble, { toValue: -1, duration: 90, useNativeDriver: native }), Animated.timing(wobble, { toValue: 1, duration: 90, useNativeDriver: native }), Animated.timing(wobble, { toValue: 0, duration: 90, useNativeDriver: native }), Animated.delay(900)]))
    loop.start()
    return () => loop.stop()
  }, [open])

  useEffect(() => {
    if (!open || shown) return
    setShown(true)
    wobble.setValue(0)
    playTap()
    buzz('success')
    Animated.parallel([Animated.spring(lid, { toValue: 1, friction: 5, useNativeDriver: native }), Animated.spring(pop, { toValue: 1, friction: 5, delay: 150, useNativeDriver: native })]).start()
    Animated.loop(Animated.timing(spin, { toValue: 1, duration: 6000, easing: Easing.linear, useNativeDriver: native })).start()
    setTimeout(prize.rarity === 'legendary' || prize.rarity === 'epic' ? playBig : playCoin, 250)
  }, [open])

  const r = RARITY[prize.rarity]
  const glow = r.color()
  const w = size
  const h = size * 0.8
  return (
    <Pressable onPress={onOpen} disabled={open} style={{ alignItems: 'center' }}>
      <View style={{ width: w * 1.6, height: h * 1.5, alignItems: 'center', justifyContent: 'flex-end' }}>
        {open ? (
          <Animated.View style={{ position: 'absolute', top: 0, width: w * 1.6, height: w * 1.6, opacity: pop, transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
            <Svg width={w * 1.6} height={w * 1.6} viewBox='-50 -50 100 100'>
              <G opacity={0.35}>
                {Array.from({ length: 12 }, (_, i) => (
                  <Path key={i} d='M0 0 L-5 -50 L5 -50 Z' fill={glow} transform={`rotate(${i * 30})`} />
                ))}
              </G>
              <Circle r={18} fill={glow} opacity={0.25} />
            </Svg>
          </Animated.View>
        ) : null}
        <Animated.View style={{ transform: [{ rotate: wobble.interpolate({ inputRange: [-1, 1], outputRange: ['-8deg', '8deg'] }) }, { scale: big ? 1.1 : 1 }] }}>
          <Svg width={w} height={h} viewBox='0 0 100 80'>
            {/* body */}
            <Rect x={8} y={36} width={84} height={42} rx={6} fill='#B86B2B' />
            <Rect x={8} y={36} width={84} height={8} fill='#9A5520' />
            <Rect x={8} y={36} width={10} height={42} fill='#E0A93B' />
            <Rect x={82} y={36} width={10} height={42} fill='#E0A93B' />
            <Rect x={8} y={68} width={84} height={10} rx={4} fill='#E0A93B' />
            {/* lock */}
            <Rect x={42} y={40} width={16} height={18} rx={3} fill={big ? '#FFD84D' : '#F2C230'} stroke='#9A6A10' strokeWidth={2} />
            <Circle cx={50} cy={48} r={2.5} fill='#6B4508' />
          </Svg>
        </Animated.View>
        {/* lid flips up and back when opened */}
        <Animated.View
          style={{
            position: 'absolute',
            bottom: h * 0.52,
            transform: [{ translateY: lid.interpolate({ inputRange: [0, 1], outputRange: [0, -h * 0.35] }) }, { rotate: lid.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-18deg'] }) }, { rotate: wobble.interpolate({ inputRange: [-1, 1], outputRange: ['-8deg', '8deg'] }) }]
          }}
        >
          <Svg width={w} height={h * 0.45} viewBox='0 0 100 36'>
            <Path d='M8 34 L8 20 Q8 2 50 2 Q92 2 92 20 L92 34 Z' fill='#C97A35' />
            <Path d='M8 34 L8 20 Q8 2 18 4 L18 34 Z' fill='#E0A93B' />
            <Path d='M82 4 Q92 2 92 20 L92 34 L82 34 Z' fill='#E0A93B' />
            <Rect x={8} y={28} width={84} height={6} fill='#E0A93B' />
          </Svg>
        </Animated.View>
        {open ? (
          <Animated.View style={{ position: 'absolute', top: h * 0.1, alignItems: 'center', opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }, { translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [h * 0.5, 0] }) }] }}>
            <Text style={{ fontSize: size * 0.32 }}>{prize.freeze ? '🧊' : '💎'}</Text>
          </Animated.View>
        ) : null}
      </View>
      {open ? (
        <Animated.View style={{ alignItems: 'center', opacity: pop, marginTop: 2 }}>
          <View style={{ backgroundColor: glow, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}>
            <T weight='black' size={11} color={C.onAccent}>
              {r.label}
            </T>
          </View>
          <T weight='black' size={20} color={glow} center style={{ marginTop: 4 }}>
            {[prize.gems ? `+${prize.gems} 💎` : '', prize.freeze ? 'Streak freeze! 🧊' : ''].filter(Boolean).join(' + ')}
          </T>
        </Animated.View>
      ) : (
        <T weight='black' size={15} color={C.orange} center style={{ marginTop: 4 }}>
          {big ? 'BIG treasure chest! Tap to open 👆' : 'Treasure chest! Tap to open 👆'}
        </T>
      )}
    </Pressable>
  )
}
