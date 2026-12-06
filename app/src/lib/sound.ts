import { Platform } from 'react-native'

// Tiny synthesized sound effects (web only for now), so there are no audio assets to ship.
let ctx: AudioContext | null = null

function audio(): AudioContext | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null
  const AC = (window as any).AudioContext || (window as any).webkitAudioContext
  if (!AC) return null
  ctx = ctx ?? new AC()
  return ctx
}

function note(freq: number, start: number, dur: number, type: OscillatorType = 'triangle', vol = 0.18) {
  const a = audio()
  if (!a) return
  const o = a.createOscillator()
  const g = a.createGain()
  o.type = type
  o.frequency.value = freq
  g.gain.setValueAtTime(0, a.currentTime + start)
  g.gain.linearRampToValueAtTime(vol, a.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + start + dur)
  o.connect(g).connect(a.destination)
  o.start(a.currentTime + start)
  o.stop(a.currentTime + start + dur + 0.05)
}

export function playSuccess() {
  ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(f, i * 0.08, 0.35))
}

export function playBig() {
  ;[392, 523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => note(f, i * 0.07, 0.5, 'square', 0.08))
  ;[1046.5, 1318.5, 1568].forEach((f) => note(f, 0.5, 0.8, 'triangle', 0.12))
}

export function playCoin() {
  note(987.77, 0, 0.08, 'square', 0.08)
  note(1318.5, 0.08, 0.3, 'square', 0.08)
}

export function playTap() {
  note(660, 0, 0.06, 'sine', 0.08)
}
