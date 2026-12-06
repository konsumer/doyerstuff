import { useEffect, useRef } from 'react'
import { Animated, Easing, Platform, Text, View } from 'react-native'
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg'
import type { Activity, Anim, Spot } from '../lib/activities'
import { C } from '../lib/theme'
import { Bow, Flute, Mic, Pan, Sax, Trumpet, Violin, YogaMat } from './Instruments'
import Bird, { type Mood } from './Bird'

const useNative = Platform.OS !== 'web'

type Scene = Anim | 'blow' | 'bow' | 'ride' | 'mat' | 'sing'

const SPEED: Record<Scene, number> = { bounce: 900, drum: 360, strum: 1400, run: 420, float: 2600, lift: 1300, read: 3200, wiggle: 500, wear: 2200, clean: 800, cook: 1100, blow: 1300, bow: 900, ride: 520, mat: 2400, sing: 1400 }

// Some props only make sense held one way, whatever animation was picked: instruments go to the beak,
// bikes get ridden, mats get stretched on. Keyed by the emoji so custom activities get it too.
const POSES: Record<string, { scene: Scene; draw?: string }> = {
  '🎺': { scene: 'blow', draw: 'trumpet' },
  '🎷': { scene: 'blow', draw: 'sax' },
  '🪈': { scene: 'blow', draw: 'flute' },
  '🎻': { scene: 'bow', draw: 'violin' },
  '🎤': { scene: 'sing', draw: 'mic' },
  '🚲': { scene: 'ride' },
  '🛹': { scene: 'ride' },
  '🛼': { scene: 'ride' },
  '🧘': { scene: 'mat' },
  yogamat: { scene: 'mat' }
}

// where a worn prop sits on Doy: [center x, center y, size], as fractions of the scene size
const SPOTS: Record<Spot, [number, number, number]> = {
  eyes: [0.5, 0.41, 0.42],
  mouth: [0.5, 0.53, 0.24],
  head: [0.5, 0.1, 0.28],
  wing: [0.22, 0.56, 0.26],
  body: [0.5, 0.68, 0.32],
  feet: [0.5, 0.84, 0.24],
  side: [0.86, 0.42, 0.24]
}

function wave(t: Animated.Value, from: number | string, to: number | string, phase = 0) {
  // smooth back-and-forth over one loop, optionally phase-shifted by half a cycle
  const a = phase ? to : from
  const b = phase ? from : to
  return t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [a, b, a] as any })
}

function DrumKit({ w }: { w: number }) {
  return (
    <Svg width={w} height={w * 0.6} viewBox='0 0 100 60'>
      <Rect x={12} y={20} width={76} height={30} fill='#E8453C' />
      <Ellipse cx={50} cy={50} rx={38} ry={8} fill='#B8312A' />
      <Path d='M12 24 L24 46 L36 24 L48 46 L60 24 L72 46 L84 24 L88 28' stroke='#FFC83D' strokeWidth={3} fill='none' strokeLinejoin='round' />
      <Ellipse cx={50} cy={20} rx={38} ry={8} fill='#F7F3EC' stroke='#CDBFAF' strokeWidth={2} />
    </Svg>
  )
}

function Dumbbell({ w }: { w: number }) {
  return (
    <Svg width={w} height={w * 0.35} viewBox='0 0 100 35'>
      <Rect x={14} y={14} width={72} height={7} rx={3} fill='#9AA3AF' />
      <Rect x={4} y={3} width={14} height={29} rx={4} fill='#4B5563' />
      <Rect x={82} y={3} width={14} height={29} rx={4} fill='#4B5563' />
      <Rect x={16} y={7} width={6} height={21} rx={2} fill='#6B7280' />
      <Rect x={78} y={7} width={6} height={21} rx={2} fill='#6B7280' />
    </Svg>
  )
}

function Sparkle({ s }: { s: number }) {
  return (
    <Svg width={s} height={s} viewBox='0 0 20 20'>
      <Path d='M10 0 L12 8 L20 10 L12 12 L10 20 L8 12 L0 10 L8 8 Z' fill='#FFC83D' />
      <Circle cx={10} cy={10} r={2} fill='#fff' />
    </Svg>
  )
}

function Prop({ prop, size }: { prop: string; size: number }) {
  if (prop === 'drumkit') return <DrumKit w={size} />
  if (prop === 'dumbbell') return <Dumbbell w={size} />
  return <Text style={{ fontSize: size * 0.8, lineHeight: size, textAlign: 'center' }}>{prop}</Text>
}

interface Props {
  activity: Activity
  size?: number
  mood?: Mood
  color?: string
  playing?: boolean
}

// Doy doing the activity. Every animation preset is a single looping value so it stays cheap.
export default function Character({ activity, size = 140, mood = 'normal', color, playing = true }: Props) {
  const t = useRef(new Animated.Value(0)).current
  const pose = POSES[activity.prop]
  const anim: Scene = pose?.scene ?? activity.anim

  useEffect(() => {
    if (!playing) {
      t.setValue(0)
      return
    }
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: SPEED[anim], easing: Easing.linear, useNativeDriver: useNative }))
    loop.start()
    return () => loop.stop()
  }, [anim, playing, t])

  const S = size
  const bird = (scale: number, style: any = {}) => (
    <Animated.View style={[{ position: 'absolute', left: (S - S * scale) / 2, top: 0 }, style]}>
      <Bird size={S * scale} mood={mood} color={color} />
    </Animated.View>
  )

  let body: React.ReactNode
  const beakY = (k: number) => S * k * (70 / 120) // where the beak sits for a bird drawn at scale k
  const notes = (
    <>
      {[0, 1].map((i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: S * (0.7 + i * 0.12),
            top: S * (0.16 + i * 0.08),
            opacity: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: i ? [0.9, 0, 0.9] : [0, 0.9, 0] }),
            transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [S * 0.06, -S * 0.06] }) }]
          }}
        >
          <Text style={{ fontSize: S * 0.13, color: C.orange, fontWeight: '900' }}>{i ? '♫' : '♪'}</Text>
        </Animated.View>
      ))}
    </>
  )

  switch (anim) {
    case 'blow': {
      // playing a wind instrument: mouthpiece at the beak, bell up and out
      const sway = wave(t, '-4deg', '4deg')
      const k = 0.78
      const by = beakY(k)
      const draw = pose?.draw
      let horn: React.ReactNode
      if (draw === 'sax') {
        const w = S * 0.34
        horn = (
          <Animated.View style={{ position: 'absolute', left: S * 0.5 - w * 0.08, top: by - w * 0.05, transformOrigin: '8% 3%', transform: [{ rotate: wave(t, '-6deg', '2deg') as any }] }}>
            <Sax w={w} />
          </Animated.View>
        )
      } else if (draw === 'flute') {
        const w = S * 0.62
        horn = (
          <Animated.View style={{ position: 'absolute', left: S * 0.5 - w * 0.09, top: by - w * 0.03, transformOrigin: '9% 50%', transform: [{ rotate: wave(t, '6deg', '10deg') as any }] }}>
            <Flute w={w} />
          </Animated.View>
        )
      } else {
        const w = S * 0.58
        horn = (
          <Animated.View style={{ position: 'absolute', left: S * 0.5 - w * 0.02, top: by - w * 0.18 + S * 0.03, transformOrigin: '0% 50%', transform: [{ rotate: wave(t, '-15deg', '-9deg') as any }] }}>
            <Trumpet w={w} />
          </Animated.View>
        )
      }
      body = (
        <>
          {bird(k, { transform: [{ rotate: sway }] })}
          {horn}
          {notes}
        </>
      )
      break
    }
    case 'bow': {
      // violin tucked under the chin on Doy's left (our right), bow sawing across
      const k = 0.8
      const w = S * 0.46
      const saw = wave(t, -S * 0.07, S * 0.05)
      body = (
        <>
          {bird(k, { transform: [{ rotate: wave(t, '-3deg', '3deg') as any }] })}
          <View style={{ position: 'absolute', left: S * 0.52, top: S * 0.44, transformOrigin: '0% 50%', transform: [{ rotate: '-18deg' }] }}>
            <Violin w={w} />
          </View>
          <Animated.View style={{ position: 'absolute', left: S * 0.48, top: S * 0.5, transform: [{ translateX: saw }, { translateY: wave(t, S * 0.02, -S * 0.015) }, { rotate: '62deg' }] }}>
            <Bow w={S * 0.42} />
          </Animated.View>
          {notes}
        </>
      )
      break
    }
    case 'sing': {
      const k = 0.8
      const w = S * 0.14
      body = (
        <>
          {bird(k, { transform: [{ rotate: wave(t, '-5deg', '5deg') as any }] })}
          <Animated.View style={{ position: 'absolute', left: S * 0.5, top: beakY(k) - w * 0.2, transformOrigin: '50% 10%', transform: [{ rotate: wave(t, '-30deg', '-22deg') as any }] }}>
            <Mic w={w} />
          </Animated.View>
          {notes}
        </>
      )
      break
    }
    case 'ride': {
      // Doy perched on the bike / board, rolling along
      const bump = wave(t, 0, -S * 0.025)
      const k = activity.prop === '🚲' ? 0.6 : 0.72
      body = (
        <>
          {[0.3, 0.46].map((y, i) => (
            <Animated.View key={i} style={{ position: 'absolute', left: S * (0.02 + i * 0.04), top: S * y, width: S * 0.13, height: S * 0.025, borderRadius: S * 0.02, backgroundColor: C.scheme === 'dark' ? '#5A4E46' : '#E9DCCB', opacity: wave(t, 0.3, 1, i % 2) }} />
          ))}
          <Animated.View style={{ position: 'absolute', left: 0, top: 0, width: S, height: S, transform: [{ translateY: bump }] }}>
            <View style={{ position: 'absolute', left: (S - S * k) / 2, top: activity.prop === '🚲' ? S * 0.02 : S * 0.04 }}>
              <Bird size={S * k} mood={mood} color={color} />
            </View>
            <View style={{ position: 'absolute', left: 0, width: S, top: activity.prop === '🚲' ? S * 0.36 : S * 0.6, alignItems: 'center' }}>
              <Prop prop={activity.prop} size={activity.prop === '🚲' ? S * 0.72 : S * 0.5} />
            </View>
          </Animated.View>
        </>
      )
      break
    }
    case 'mat': {
      // stretching on a yoga mat: reach up, squish down
      const stretch = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.12, 1] })
      const squish = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.92, 1] })
      body = (
        <>
          <View style={{ position: 'absolute', left: S * 0.06, top: S * 0.74 }}>
            <YogaMat w={S * 0.88} />
          </View>
          <Animated.View style={{ position: 'absolute', left: S * 0.12, top: S * 0.02, transformOrigin: '50% 100%', transform: [{ scaleY: stretch }, { scaleX: squish }] }}>
            <Bird size={S * 0.76} mood={mood} color={color} />
          </Animated.View>
          <Animated.View style={{ position: 'absolute', right: S * 0.02, top: S * 0.1, opacity: wave(t, 0.2, 1) }}>
            <Sparkle s={S * 0.12} />
          </Animated.View>
        </>
      )
      break
    }
    case 'drum': {
      const bob = wave(t, 0, S * 0.03)
      const left = wave(t, '-50deg', '-20deg')
      const right = wave(t, '50deg', '20deg', 1)
      const stick = (x: number, rot: any) => <Animated.View style={{ position: 'absolute', left: x, top: S * 0.5, width: S * 0.035, height: S * 0.26, borderRadius: S * 0.02, backgroundColor: '#C58B4E', transformOrigin: '50% 0%', transform: [{ rotate: rot }] }} />
      if (activity.prop !== 'drumkit') {
        // piano / keyboard / laptop: bob and tap the prop
        const tap = wave(t, 0, S * 0.025, 1)
        body = (
          <>
            {bird(0.78, { transform: [{ translateY: bob }] })}
            <Animated.View style={{ position: 'absolute', left: S * 0.2, top: S * 0.56, width: S * 0.6, transform: [{ translateY: tap }] }}>
              <Prop prop={activity.prop} size={S * 0.5} />
            </Animated.View>
          </>
        )
        break
      }
      body = (
        <>
          {bird(0.78, { transform: [{ translateY: bob }] })}
          <View style={{ position: 'absolute', left: S * 0.1, top: S * 0.6 }}>
            <DrumKit w={S * 0.8} />
          </View>
          {stick(S * 0.3, left)}
          {stick(S * 0.66, right)}
        </>
      )
      break
    }
    case 'strum': {
      const sway = wave(t, '-7deg', '7deg')
      const pr = wave(t, '-28deg', '-12deg')
      body = (
        <>
          {bird(0.84, { transform: [{ rotate: sway }] })}
          <Animated.View style={{ position: 'absolute', left: S * 0.42, top: S * 0.42, transform: [{ rotate: pr }] }}>
            <Prop prop={activity.prop} size={S * 0.5} />
          </Animated.View>
        </>
      )
      break
    }
    case 'run': {
      const hop = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -S * 0.07, 0] })
      const slide = wave(t, 0, -S * 0.04)
      body = (
        <>
          {[0.32, 0.5, 0.68].map((y, i) => (
            <Animated.View key={i} style={{ position: 'absolute', left: S * (0.02 + i * 0.03), top: S * y, width: S * 0.14, height: S * 0.025, borderRadius: S * 0.02, backgroundColor: '#E9DCCB', opacity: wave(t, 0.3, 1, i % 2) }} />
          ))}
          {bird(0.8, { transform: [{ translateY: hop }, { rotate: '10deg' }] })}
          <Animated.View style={{ position: 'absolute', left: S * 0.02, top: S * 0.6, transform: [{ translateX: slide }] }}>
            <Prop prop={activity.prop} size={S * 0.36} />
          </Animated.View>
        </>
      )
      break
    }
    case 'float': {
      const up = wave(t, 0, -S * 0.08)
      body = (
        <>
          <View style={{ position: 'absolute', left: S * 0.2, top: S * 0.88, width: S * 0.6, height: S * 0.08, borderRadius: S, backgroundColor: 'rgba(0,0,0,0.08)' }} />
          {bird(0.8, { transform: [{ translateY: up }] })}
          <Animated.View style={{ position: 'absolute', left: S * 0.02, top: S * 0.12, opacity: wave(t, 0.2, 1) }}>
            <Sparkle s={S * 0.14} />
          </Animated.View>
          <Animated.View style={{ position: 'absolute', right: S * 0.04, top: S * 0.3, opacity: wave(t, 1, 0.2) }}>
            <Sparkle s={S * 0.1} />
          </Animated.View>
          <Animated.View style={{ position: 'absolute', right: S * 0.0, top: S * 0.62, transform: [{ translateY: up }] }}>
            <Prop prop={activity.prop} size={S * 0.3} />
          </Animated.View>
        </>
      )
      break
    }
    case 'lift': {
      const lift = t.interpolate({ inputRange: [0, 0.4, 0.6, 1], outputRange: [S * 0.08, -S * 0.04, -S * 0.04, S * 0.08] })
      const squash = t.interpolate({ inputRange: [0, 0.4, 0.6, 1], outputRange: [1, 0.94, 0.94, 1] })
      body = (
        <>
          {bird(0.78, { top: S * 0.18, transform: [{ scaleY: squash }] })}
          <Animated.View style={{ position: 'absolute', left: S * 0.1, top: S * 0.02, width: S * 0.8, alignItems: 'center', transform: [{ translateY: lift }] }}>
            <Prop prop={activity.prop} size={activity.prop === 'dumbbell' ? S * 0.8 : S * 0.32} />
          </Animated.View>
        </>
      )
      break
    }
    case 'read': {
      const tilt = wave(t, '-5deg', '5deg')
      body = (
        <>
          {bird(0.82, { transform: [{ rotate: tilt }] })}
          <View style={{ position: 'absolute', left: S * 0.25, top: S * 0.5, width: S * 0.5, alignItems: 'center' }}>
            <Prop prop={activity.prop} size={S * 0.46} />
          </View>
        </>
      )
      break
    }
    case 'wear': {
      // Doy proudly wearing the thing, with a little twinkle
      const bob = wave(t, 0, -S * 0.03)
      const [cx, cy, sz] = SPOTS[activity.spot ?? 'body']
      body = (
        <>
          <Animated.View style={{ position: 'absolute', left: 0, top: 0, width: S, height: S, transform: [{ translateY: bob }] }}>
            <View style={{ position: 'absolute', left: S * 0.08, top: 0 }}>
              <Bird size={S * 0.84} mood={mood} color={color} />
            </View>
            <View style={{ position: 'absolute', left: cx * S - (sz * S) / 2, top: cy * S - (sz * S) / 2, width: sz * S, height: sz * S, alignItems: 'center', justifyContent: 'center' }}>
              <Prop prop={activity.prop} size={sz * S} />
            </View>
          </Animated.View>
          <Animated.View style={{ position: 'absolute', right: S * 0.02, top: S * 0.04, opacity: wave(t, 0.1, 1) }}>
            <Sparkle s={S * 0.13} />
          </Animated.View>
          <Animated.View style={{ position: 'absolute', left: S * 0.02, top: S * 0.3, opacity: wave(t, 1, 0.1) }}>
            <Sparkle s={S * 0.09} />
          </Animated.View>
        </>
      )
      break
    }
    case 'clean': {
      // scrub scrub: the prop sweeps back and forth while bubbles float up
      const bob = wave(t, 0, S * 0.02)
      const sweep = wave(t, -S * 0.12, S * 0.03)
      const tilt = wave(t, '-25deg', '12deg')
      body = (
        <>
          {[0, 1, 2].map((i) => (
            <Animated.View
              key={i}
              style={{
                position: 'absolute',
                left: S * (0.16 + i * 0.3),
                top: S * (0.62 - (i % 2) * 0.1),
                width: S * (0.07 + (i % 2) * 0.04),
                height: S * (0.07 + (i % 2) * 0.04),
                borderRadius: S,
                borderWidth: Math.max(1, S * 0.012),
                borderColor: '#9ED8FF',
                backgroundColor: 'rgba(200,236,255,0.35)',
                opacity: t.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.9, 0] }),
                transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: i === 1 ? [0, -S * 0.2] : [-S * 0.05, -S * 0.3] }) }]
              }}
            />
          ))}
          {bird(0.8, { transform: [{ translateY: bob }] })}
          <Animated.View style={{ position: 'absolute', left: S * 0.52, top: S * 0.5, transform: [{ translateX: sweep }, { rotate: tilt }] }}>
            <Prop prop={activity.prop} size={S * 0.42} />
          </Animated.View>
        </>
      )
      break
    }
    case 'cook': {
      // Doy holds the pan by the handle; the food flips up out of it, steam rises
      const tilt = t.interpolate({ inputRange: [0, 0.25, 0.5, 1], outputRange: ['0deg', '-10deg', '2deg', '0deg'] })
      const fly = t.interpolate({ inputRange: [0, 0.2, 0.45, 0.7, 1], outputRange: [0, -S * 0.04, -S * 0.2, 0, 0] })
      const flip = t.interpolate({ inputRange: [0, 0.2, 0.7, 1], outputRange: ['0deg', '0deg', '360deg', '360deg'] })
      const bob = wave(t, 0, S * 0.015)
      const egg = activity.prop === '🍳'
      const pw = S * 0.54
      body = (
        <>
          {bird(0.8, { transform: [{ translateY: bob }] })}
          {[0, 1].map((i) => (
            <Animated.View
              key={i}
              style={{
                position: 'absolute',
                left: S * (0.76 + i * 0.1),
                top: S * 0.38,
                width: S * 0.035,
                height: S * 0.14,
                borderRadius: S,
                backgroundColor: C.scheme === 'dark' ? 'rgba(255,255,255,0.35)' : 'rgba(160,150,140,0.35)',
                opacity: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: i ? [0.8, 0, 0.8] : [0, 0.8, 0] }),
                transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -S * 0.1] }) }, { rotate: i ? '12deg' : '-12deg' }]
              }}
            />
          ))}
          <Animated.View style={{ position: 'absolute', left: S * 0.52, top: S * 0.55, transformOrigin: '0% 50%', transform: [{ rotate: tilt }] }}>
            <Pan w={pw} egg={egg} />
          </Animated.View>
          {!egg ? (
            <Animated.View style={{ position: 'absolute', left: S * 0.52 + pw * 0.7 - S * 0.1, top: S * 0.49, width: S * 0.2, alignItems: 'center', transform: [{ translateY: fly }, { rotate: flip }] }}>
              <Prop prop={activity.prop} size={S * 0.2} />
            </Animated.View>
          ) : null}
        </>
      )
      break
    }
    case 'wiggle': {
      const wig = wave(t, '-18deg', '18deg')
      const bob = wave(t, 0, S * 0.02)
      body = (
        <>
          {bird(0.82, { transform: [{ translateY: bob }] })}
          <Animated.View style={{ position: 'absolute', left: S * 0.56, top: S * 0.48, transform: [{ rotate: wig }] }}>
            <Prop prop={activity.prop} size={S * 0.42} />
          </Animated.View>
        </>
      )
      break
    }
    default: {
      const hop = t.interpolate({ inputRange: [0, 0.3, 0.5, 0.7, 1], outputRange: [0, -S * 0.1, -S * 0.12, -S * 0.1, 0] })
      const pbob = wave(t, '-10deg', '10deg')
      body = (
        <>
          {bird(0.8, { top: S * 0.14, transform: [{ translateY: hop }] })}
          <Animated.View style={{ position: 'absolute', right: S * 0.0, top: S * 0.02, transform: [{ rotate: pbob }] }}>
            <Prop prop={activity.prop} size={S * 0.36} />
          </Animated.View>
        </>
      )
    }
  }

  return <View style={{ width: S, height: S }}>{body}</View>
}
