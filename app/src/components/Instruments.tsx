import Svg, { Circle, Ellipse, G, Line, Path, Rect } from 'react-native-svg'

// Hand-drawn props whose orientation matters (emoji versions point different ways on every platform).
const BRASS = '#F2C14E'
const BRASS_DARK = '#C9962B'
const BRASS_LIGHT = '#FFE08A'

// horizontal, mouthpiece on the left (x=0, y=18), bell opening on the right
export function Trumpet({ w }: { w: number }) {
  return (
    <Svg width={w} height={w * 0.36} viewBox='0 0 100 36'>
      <Rect x={0} y={15} width={9} height={6} rx={2} fill={BRASS_DARK} />
      <Rect x={8} y={16} width={62} height={4} rx={2} fill={BRASS} />
      <Rect x={22} y={25} width={36} height={4} rx={2} fill={BRASS} />
      <Rect x={20} y={18} width={4} height={11} rx={2} fill={BRASS} />
      <Rect x={56} y={18} width={4} height={11} rx={2} fill={BRASS} />
      {[33, 41, 49].map((x) => (
        <G key={x}>
          <Rect x={x} y={8} width={5} height={22} rx={1.5} fill='#D8DDE3' />
          <Rect x={x - 1} y={5} width={7} height={4} rx={1.5} fill='#AEB6BF' />
        </G>
      ))}
      <Path d='M66 15 Q86 12 97 2 L97 34 Q86 24 66 21 Z' fill={BRASS} />
      <Path d='M70 16 Q86 13 95 6' stroke={BRASS_LIGHT} strokeWidth={2} fill='none' strokeLinecap='round' />
      <Ellipse cx={97} cy={18} rx={3} ry={16} fill={BRASS_DARK} />
    </Svg>
  )
}

// mouthpiece at the top-left (x=4, y=4), bell at the bottom-right curling up
export function Sax({ w }: { w: number }) {
  return (
    <Svg width={w} height={w * 1.67} viewBox='0 0 60 100'>
      <Rect x={0} y={1} width={9} height={6} rx={2} fill='#2B211E' />
      <Path d='M7 4 Q18 6 24 20' stroke={BRASS} strokeWidth={5} fill='none' strokeLinecap='round' />
      <Path d='M24 20 C27 50 27 70 32 82 C37 94 51 92 52 80 L50 64' stroke={BRASS} strokeWidth={11} fill='none' strokeLinecap='round' />
      <Path d='M25 26 C27 50 27 68 30 78' stroke={BRASS_LIGHT} strokeWidth={2} fill='none' strokeLinecap='round' />
      <Path d='M40 66 L60 66 L56 56 L44 56 Z' fill={BRASS} />
      <Ellipse cx={50} cy={56} rx={6} ry={2.5} fill={BRASS_DARK} />
      {[34, 44, 54, 64].map((y) => (
        <Circle key={y} cx={24 + (y - 30) * 0.08} cy={y} r={2.6} fill='#D8DDE3' stroke={BRASS_DARK} strokeWidth={0.8} />
      ))}
    </Svg>
  )
}

// horizontal, mouth hole near the left end
export function Flute({ w }: { w: number }) {
  return (
    <Svg width={w} height={w * 0.1} viewBox='0 0 100 10'>
      <Rect x={0} y={3} width={100} height={4.5} rx={2.2} fill='#D6DCE4' />
      <Rect x={0} y={3} width={100} height={1.4} rx={0.7} fill='#F4F6F9' />
      <Ellipse cx={9} cy={5.2} rx={1.8} ry={1.2} fill='#5A6470' />
      {[40, 48, 56, 64, 72, 80].map((x) => (
        <Circle key={x} cx={x} cy={5.2} r={1.8} fill='#AEB6BF' />
      ))}
    </Svg>
  )
}

// horizontal, body on the left (goes under the chin), scroll on the right
export function Violin({ w }: { w: number }) {
  return (
    <Svg width={w} height={w * 0.4} viewBox='0 0 100 40'>
      <Ellipse cx={13} cy={20} rx={13} ry={15} fill='#B5562B' />
      <Ellipse cx={34} cy={20} rx={11} ry={12.5} fill='#B5562B' />
      <Rect x={18} y={11} width={10} height={18} fill='#B5562B' />
      <Ellipse cx={20} cy={20} rx={16} ry={9} fill='#C96A3A' opacity={0.5} />
      <Rect x={4} y={17} width={10} height={6} rx={2} fill='#2B211E' />
      <Rect x={40} y={17.5} width={44} height={5} rx={2} fill='#2B211E' />
      <Circle cx={89} cy={20} r={5} fill='#8A3F1D' />
      <Circle cx={89} cy={20} r={2} fill='#B5562B' />
      {[18.6, 19.6, 20.4, 21.4].map((y) => (
        <Line key={y} x1={10} y1={y} x2={84} y2={y} stroke='#F3E9D2' strokeWidth={0.4} />
      ))}
    </Svg>
  )
}

export function Bow({ w }: { w: number }) {
  return (
    <Svg width={w} height={w * 0.08} viewBox='0 0 100 8'>
      <Rect x={0} y={1} width={100} height={2.5} rx={1.2} fill='#7A4A2A' />
      <Line x1={4} y1={5.5} x2={92} y2={5.5} stroke='#F3E9D2' strokeWidth={1.4} />
      <Rect x={0} y={1} width={8} height={6} rx={1.5} fill='#2B211E' />
    </Svg>
  )
}

// vertical, grill on top
export function Mic({ w }: { w: number }) {
  return (
    <Svg width={w} height={w * 2.6} viewBox='0 0 30 78'>
      <Rect x={10.5} y={24} width={9} height={52} rx={4.5} fill='#2E2E33' />
      <Rect x={9.5} y={24} width={11} height={5} rx={2} fill='#9AA3AF' />
      <Circle cx={15} cy={13} r={12.5} fill='#BFC5CC' />
      <G stroke='#8E969F' strokeWidth={1}>
        <Line x1={5} y1={8} x2={25} y2={8} />
        <Line x1={3} y1={13} x2={27} y2={13} />
        <Line x1={5} y1={18} x2={25} y2={18} />
        <Line x1={10} y1={2} x2={10} y2={24} />
        <Line x1={15} y1={1} x2={15} y2={25} />
        <Line x1={20} y1={2} x2={20} y2={24} />
      </G>
    </Svg>
  )
}

export function YogaMat({ w }: { w: number }) {
  return (
    <Svg width={w} height={w * 0.22} viewBox='0 0 100 22'>
      <Path d='M10 6 L92 6 L100 18 L2 18 Z' fill='#9B6BFF' />
      <Path d='M10 6 L92 6 L94 9 L8 9 Z' fill='#B793FF' />
      <Ellipse cx={96} cy={14} rx={4} ry={6} fill='#7546DB' />
      <Ellipse cx={96} cy={14} rx={2} ry={3.4} fill='#9B6BFF' />
    </Svg>
  )
}

// frying pan seen from the side: handle on the left (held in Doy's wing), pan on the right
export function Pan({ w, egg }: { w: number; egg?: boolean }) {
  return (
    <Svg width={w} height={w * 0.4} viewBox='0 0 100 40'>
      <Rect x={0} y={17} width={42} height={6} rx={3} fill='#3A3A40' />
      <Rect x={2} y={18} width={14} height={4} rx={2} fill='#B5562B' />
      <Path d='M42 20 Q44 33 70 33 Q96 33 98 20 Z' fill='#2E2E33' />
      <Ellipse cx={70} cy={20} rx={28} ry={7} fill='#45454D' />
      <Ellipse cx={70} cy={20} rx={24} ry={5} fill='#55555E' />
      {egg ? (
        <G>
          <Path d='M58 20 Q60 14 68 16 Q76 13 80 18 Q84 23 74 24 Q64 26 58 20 Z' fill='#FFFFFF' />
          <Ellipse cx={70} cy={18.5} rx={4.5} ry={3} fill='#FFB627' />
        </G>
      ) : null}
    </Svg>
  )
}
