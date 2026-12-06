import AsyncStorage from '@react-native-async-storage/async-storage'
import { Platform } from 'react-native'

export type Scheme = 'light' | 'dark'

const accents = {
  orange: '#FF8A1F',
  orangeDark: '#D96A00',
  green: '#36C26E',
  greenDark: '#23974F',
  blue: '#3FA9F5',
  blueDark: '#1F84CF',
  red: '#FF4D4F',
  redDark: '#C9302C',
  purple: '#9B6BFF',
  purpleDark: '#7546DB',
  yellow: '#FFC83D',
  flame: '#FF6B1A',
  onAccent: '#FFFFFF'
}

const light = {
  ...accents,
  scheme: 'light' as Scheme,
  bg: '#FFF7EA',
  card: '#FFFFFF',
  ink: '#3B2E2A',
  muted: '#9A8C86',
  line: '#F1E4D3',
  gray: '#E9E1D7',
  grayDark: '#CFC3B5',
  party: '#FFF2C7'
}

const dark: typeof light = {
  ...accents,
  scheme: 'dark',
  bg: '#1A1614',
  card: '#26201D',
  ink: '#F6EEE7',
  muted: '#A3958D',
  line: '#3A312C',
  gray: '#3A322D',
  grayDark: '#2A2420',
  party: '#2E2512'
}

// A live palette: components read C.* while rendering, and the root re-renders the tree when the
// system theme changes (see app/_layout.tsx).
export const C = { ...light }

export function applyScheme(s: Scheme) {
  Object.assign(C, s === 'dark' ? dark : light)
}

// translucent wash of a color: works on both light and dark backgrounds
export function wash(color: string, strength = 0.13): string {
  return (
    color +
    Math.round(strength * 255)
      .toString(16)
      .padStart(2, '0')
  )
}

// the pastel activity tiles are lovely on cream but glare in the dark, so soften them there
export function tile(color: string): string {
  return C.scheme === 'dark' ? wash(color, 0.22) : color
}

export const F = {
  regular: 'Nunito_600SemiBold',
  bold: 'Nunito_800ExtraBold',
  black: 'Nunito_900Black'
}

export const BIRD_COLORS = ['#FFC23C', '#FF8A5B', '#FF6FAE', '#B78CFF', '#5BB8FF', '#4FD1A5', '#9BD94A', '#C9A27E']

export const native = Platform.OS !== 'web'

// user override: follow the system, or force light/dark (saved on the device)
export type ThemePref = 'system' | Scheme
let pref: ThemePref = 'system'
const listeners = new Set<() => void>()

export const themePref = {
  get: () => pref,
  set(p: ThemePref) {
    pref = p
    AsyncStorage.setItem('doyer.theme', p).catch(() => {})
    listeners.forEach((l) => l())
  },
  subscribe(l: () => void) {
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  },
  async load() {
    const v = await AsyncStorage.getItem('doyer.theme').catch(() => null)
    if (v === 'light' || v === 'dark' || v === 'system') themePref.set(v)
  }
}
