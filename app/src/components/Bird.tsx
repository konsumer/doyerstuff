import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg'

export type Mood = 'happy' | 'normal' | 'worried' | 'angry' | 'panic' | 'sad' | 'party'

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.replace('#', ''), 16)
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)))
  const r = ch((n >> 16) & 255)
  const g = ch((n >> 8) & 255)
  const b = ch(n & 255)
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)
}

const INK = '#2B211E'
const BEAK = '#FF8A3D'

// Doy: a round little bird. Original design for this app.
export default function Bird({ size = 120, color = '#FFC23C', mood = 'normal' }: { size?: number; color?: string; mood?: Mood }) {
  const dark = shade(color, -0.18)
  const light = shade(color, 0.55)
  const open = mood === 'happy' || mood === 'panic' || mood === 'party'
  const angry = mood === 'angry'

  return (
    <Svg width={size} height={size} viewBox='0 0 120 120'>
      {/* feet */}
      <Ellipse cx={48} cy={104} rx={8} ry={4} fill={BEAK} />
      <Ellipse cx={72} cy={104} rx={8} ry={4} fill={BEAK} />
      {/* tuft */}
      <G fill={dark}>
        <Ellipse cx={53} cy={27} rx={4} ry={9} transform='rotate(-25 53 27)' />
        <Ellipse cx={60} cy={24} rx={4} ry={10} />
        <Ellipse cx={67} cy={27} rx={4} ry={9} transform='rotate(25 67 27)' />
      </G>
      {/* wings */}
      {mood === 'party' ? (
        <G fill={dark}>
          <Ellipse cx={22} cy={52} rx={8} ry={15} transform='rotate(-35 22 52)' />
          <Ellipse cx={98} cy={52} rx={8} ry={15} transform='rotate(35 98 52)' />
        </G>
      ) : (
        <G fill={dark}>
          <Ellipse cx={25} cy={74} rx={8} ry={15} transform='rotate(18 25 74)' />
          <Ellipse cx={95} cy={74} rx={8} ry={15} transform='rotate(-18 95 74)' />
        </G>
      )}
      {/* body */}
      <Circle cx={60} cy={66} r={38} fill={color} />
      <Ellipse cx={60} cy={82} rx={24} ry={19} fill={light} />
      {/* cheeks */}
      <Ellipse cx={34} cy={73} rx={6.5} ry={4} fill={angry ? '#FF4D4F' : '#FF8FA3'} opacity={angry ? 0.75 : 0.55} />
      <Ellipse cx={86} cy={73} rx={6.5} ry={4} fill={angry ? '#FF4D4F' : '#FF8FA3'} opacity={angry ? 0.75 : 0.55} />
      {/* eyes */}
      {mood === 'happy' || mood === 'party' ? (
        <G stroke={INK} strokeWidth={4.5} strokeLinecap='round' fill='none'>
          <Path d='M38 61 Q46 50 54 61' />
          <Path d='M66 61 Q74 50 82 61' />
        </G>
      ) : mood === 'sad' ? (
        <G>
          <Circle cx={46} cy={60} r={10} fill='#fff' />
          <Circle cx={74} cy={60} r={10} fill='#fff' />
          <Circle cx={46} cy={63} r={5.5} fill={INK} />
          <Circle cx={74} cy={63} r={5.5} fill={INK} />
          <Path d='M35 57 Q46 50 57 57 L57 50 L35 50 Z' fill={color} />
          <Path d='M63 57 Q74 50 85 57 L85 50 L63 50 Z' fill={color} />
          <Path d='M40 70 Q37 76 40 79 Q43 76 40 70 Z' fill='#7FD3FF' />
        </G>
      ) : (
        <G>
          <Circle cx={46} cy={58} r={mood === 'panic' ? 12.5 : 11} fill='#fff' />
          <Circle cx={74} cy={58} r={mood === 'panic' ? 12.5 : 11} fill='#fff' />
          <Circle cx={47} cy={60} r={mood === 'panic' ? 3.5 : 6.5} fill={INK} />
          <Circle cx={73} cy={60} r={mood === 'panic' ? 3.5 : 6.5} fill={INK} />
          {mood !== 'panic' && <Circle cx={49.5} cy={57} r={2.3} fill='#fff' />}
          {mood !== 'panic' && <Circle cx={75.5} cy={57} r={2.3} fill='#fff' />}
        </G>
      )}
      {/* brows */}
      {(mood === 'worried' || mood === 'panic' || mood === 'sad') && (
        <G stroke={INK} strokeWidth={3.5} strokeLinecap='round'>
          <Path d='M37 45 L53 40' />
          <Path d='M67 40 L83 45' />
        </G>
      )}
      {angry && (
        <G stroke={INK} strokeWidth={4} strokeLinecap='round'>
          <Path d='M36 41 L54 49' />
          <Path d='M66 49 L84 41' />
        </G>
      )}
      {/* beak */}
      {open ? (
        <G>
          <Path d='M51 69 L60 64 L69 69 Z' fill={BEAK} />
          <Path d='M53 71 L67 71 Q60 84 53 71 Z' fill='#C9302C' />
          <Path d='M53 71 L67 71 L60 76 Z' fill={BEAK} />
        </G>
      ) : (
        <Path d='M51 69 L60 64 L69 69 L60 76 Z' fill={BEAK} />
      )}
      {/* sweat */}
      {(mood === 'worried' || mood === 'panic') && <Path d='M92 36 Q86 46 92 49 Q98 46 92 36 Z' fill='#7FD3FF' />}
      {mood === 'panic' && <Path d='M24 40 Q19 48 24 51 Q29 48 24 40 Z' fill='#7FD3FF' />}
      {angry && (
        <G stroke='#FF4D4F' strokeWidth={3} strokeLinecap='round'>
          <Path d='M90 30 L96 36' />
          <Path d='M96 30 L90 36' />
        </G>
      )}
    </Svg>
  )
}
