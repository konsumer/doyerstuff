import * as Haptics from 'expo-haptics'
import { useRef, useState } from 'react'
import { ActivityIndicator, Animated, Platform, Pressable, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native'
import { C, F } from '../lib/theme'

export function buzz(kind: 'light' | 'success' | 'warn' = 'light') {
  if (Platform.OS === 'web') return
  if (kind === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
  else if (kind === 'warn') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
  else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
}

export function T({ children, style, size = 16, weight = 'regular', color = C.ink, center, numberOfLines }: { children: React.ReactNode; style?: StyleProp<TextStyle>; size?: number; weight?: 'regular' | 'bold' | 'black'; color?: string; center?: boolean; numberOfLines?: number }) {
  return (
    <Text numberOfLines={numberOfLines} style={[{ fontFamily: F[weight], fontSize: size, color, textAlign: center ? 'center' : undefined }, style]}>
      {children}
    </Text>
  )
}

// [face, lip, text]; a function so it follows the current light/dark palette
const palette = () => ({
  orange: [C.orange, C.orangeDark, C.onAccent],
  green: [C.green, C.greenDark, C.onAccent],
  blue: [C.blue, C.blueDark, C.onAccent],
  red: [C.red, C.redDark, C.onAccent],
  purple: [C.purple, C.purpleDark, C.onAccent],
  white: [C.card, C.line, C.ink],
  gray: [C.gray, C.grayDark, C.muted]
})
type ButtonColor = keyof ReturnType<typeof palette>

// The chunky "3D" button: sits on a darker lip and squishes down when pressed
export function Button({ title, onPress, color = 'orange', disabled, loading, small, style, icon }: { title: string; onPress?: () => void; color?: ButtonColor; disabled?: boolean; loading?: boolean; small?: boolean; style?: StyleProp<ViewStyle>; icon?: string }) {
  const [down, setDown] = useState(false)
  const [bg, lip, fg] = palette()[disabled ? 'gray' : color]
  const depth = small ? 3 : 5
  return (
    <Pressable
      disabled={disabled || loading}
      onPress={() => {
        buzz()
        onPress?.()
      }}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      style={[{ borderRadius: 16, backgroundColor: lip, paddingBottom: down ? 0 : depth, marginTop: down ? depth : 0 }, color === 'white' && { borderWidth: 2, borderColor: C.line }, style]}
    >
      <View style={{ backgroundColor: bg, borderRadius: 14, paddingVertical: small ? 8 : 14, paddingHorizontal: small ? 14 : 20, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }}>
        {loading ? <ActivityIndicator color={fg} /> : null}
        {!loading && icon ? <Text style={{ fontSize: small ? 15 : 18 }}>{icon}</Text> : null}
        {!loading && (
          <T weight='black' size={small ? 14 : 17} color={fg} style={{ letterSpacing: 0.6, textTransform: 'uppercase' }}>
            {title}
          </T>
        )}
      </View>
    </Pressable>
  )
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>
}

export function Chip({ label, active, onPress, color = C.orange }: { label: string; active?: boolean; onPress?: () => void; color?: string }) {
  return (
    <Pressable
      onPress={() => {
        buzz()
        onPress?.()
      }}
      style={{ paddingVertical: 9, paddingHorizontal: 14, borderRadius: 14, borderWidth: 2, borderBottomWidth: 4, borderColor: active ? color : C.line, backgroundColor: active ? color + '22' : C.card }}
    >
      <T weight='bold' size={15} color={active ? color : C.ink}>
        {label}
      </T>
    </Pressable>
  )
}

export function Input(props: TextInputProps) {
  return <TextInput placeholderTextColor={C.muted} {...props} style={[styles.input, props.style]} />
}

export function Flame({ n, size = 18, dim }: { n: number; size?: number; dim?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, opacity: dim ? 0.4 : 1 }}>
      <Text style={{ fontSize: size, filter: dim ? 'grayscale(1)' : undefined } as any}>🔥</Text>
      <T weight='black' size={size} color={dim ? C.muted : C.flame}>
        {n}
      </T>
    </View>
  )
}

export function Gems({ n, size = 18 }: { n: number; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
      <Text style={{ fontSize: size }}>💎</Text>
      <T weight='black' size={size} color={C.blue}>
        {n}
      </T>
    </View>
  )
}

export function Bar({ value, color = C.yellow, height = 14 }: { value: number; color?: string; height?: number }) {
  return (
    <View style={{ height, borderRadius: height, backgroundColor: C.gray, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(4, Math.min(100, value * 100))}%`, height: '100%', borderRadius: height, backgroundColor: color }}>
        <View style={{ position: 'absolute', left: 6, right: 6, top: 3, height: Math.max(2, height / 4), borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.45)' }} />
      </View>
    </View>
  )
}

export function Bubble({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ backgroundColor: C.card, borderRadius: 18, borderWidth: 2, borderColor: C.line, paddingVertical: 12, paddingHorizontal: 16, flexShrink: 1 }, style]}>
      <View style={{ position: 'absolute', left: -9, top: 22, width: 16, height: 16, backgroundColor: C.card, borderLeftWidth: 2, borderBottomWidth: 2, borderColor: C.line, transform: [{ rotate: '45deg' }] }} />
      {children}
    </View>
  )
}

export function Pop({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  const v = useRef(new Animated.Value(0)).current
  useRef(Animated.sequence([Animated.delay(delay), Animated.spring(v, { toValue: 1, friction: 4, tension: 120, useNativeDriver: Platform.OS !== 'web' })]).start())
  return <Animated.View style={{ opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>{children}</Animated.View>
}

// getters, so the colors follow the current light/dark palette
export const styles = {
  get card(): ViewStyle {
    return { backgroundColor: C.card, borderRadius: 20, borderWidth: 2, borderBottomWidth: 5, borderColor: C.line, padding: 16 }
  },
  get input(): TextStyle {
    return { fontFamily: F.bold, fontSize: 18, color: C.ink, backgroundColor: C.card, borderWidth: 2, borderColor: C.line, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, outlineStyle: 'none' } as any
  },
  get label(): TextStyle {
    return { fontFamily: F.black, fontSize: 13, color: C.muted, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 8 }
  }
}
