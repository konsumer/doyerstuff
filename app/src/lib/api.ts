import AsyncStorage from '@react-native-async-storage/async-storage'
import { Platform } from 'react-native'

const TOKEN_KEY = 'doyer.token'
const PENDING_FRIEND = 'doyer.pendingFriend'

// On the deployed web app the API lives on the same origin. In dev (expo on :8081) or native, point at the worker.
function base(): string {
  // the web app is served by the worker itself, so it always talks to its own origin
  if (Platform.OS === 'web' && typeof location !== 'undefined' && location.port !== '8081') return ''
  // native apps (and Expo hot reload) use the deployed server, written to app/.env by `npm run deploy`
  const env = process.env.EXPO_PUBLIC_API_URL
  if (env) return env.replace(/\/$/, '')
  return 'http://localhost:8787'
}

export const API_BASE = base()

// identifies this tab/app instance, so live "sync" events it caused itself can be ignored
export const CLIENT_ID = Math.random().toString(36).slice(2, 10)

export function liveUrl(): string {
  const b = API_BASE || (typeof location !== 'undefined' ? location.origin : '')
  return b.replace(/^http/, 'ws') + '/api/live'
}

export function mediaUrl(path: string): string {
  return path.startsWith('http') ? path : API_BASE + path
}

let token: string | null = null
let onUnauthorized: (() => void) | null = null

// the session registers this so a rejected login (deleted account, wiped server) signs you out cleanly
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn
}

export async function loadToken(): Promise<string | null> {
  token = await AsyncStorage.getItem(TOKEN_KEY)
  return token
}

export async function saveToken(t: string | null) {
  token = t
  if (t) await AsyncStorage.setItem(TOKEN_KEY, t)
  else await AsyncStorage.removeItem(TOKEN_KEY)
}

export function getToken() {
  return token
}

export const pendingFriend = {
  get: () => AsyncStorage.getItem(PENDING_FRIEND),
  set: (code: string) => AsyncStorage.setItem(PENDING_FRIEND, code),
  clear: () => AsyncStorage.removeItem(PENDING_FRIEND)
}

export class ApiError extends Error {
  status: number
  data: any
  constructor(status: number, data: any) {
    super(data?.error ?? `Request failed (${status})`)
    this.status = status
    this.data = data
  }
}

export async function api<T = any>(path: string, opts: { method?: string; body?: any; form?: FormData; auth?: string } = {}): Promise<T> {
  const headers: Record<string, string> = { 'x-doyer-client': CLIENT_ID }
  const t = opts.auth ?? token
  if (t) headers.authorization = `Bearer ${t}`
  let body: any
  if (opts.form) body = opts.form
  else if (opts.body !== undefined) {
    headers['content-type'] = 'application/json'
    body = JSON.stringify(opts.body)
  }
  const res = await fetch(API_BASE + '/api' + path, { method: opts.method ?? (body ? 'POST' : 'GET'), headers, body })
  const data = await res.json().catch(() => ({}))
  if (res.status === 401 && !opts.auth && token) onUnauthorized?.()
  if (!res.ok) throw new ApiError(res.status, data)
  return data as T
}

export interface Level {
  level: number
  into: number
  need: number
}

export interface User {
  id: string
  name: string
  color: string
  tz: string
  friendCode: string
  xp: number
  level: Level
  gems: number
  freezes: number
  chestProgress: number
  chestEvery: number
}

export interface Team {
  id: string
  status: 'pending' | 'active'
  incoming: boolean
  length: number | null
  streak: number
  best: number
  partner: { id: string; name: string; color: string }
  myGoal: string
  partnerGoal: string
  meDone: boolean
  partnerDone: boolean
}

export interface Invite extends Team {
  goalTitle: string
}

export interface ChestPrize {
  gems: number
  freeze: boolean
  rarity: 'common' | 'rare' | 'epic' | 'legendary'
}

export interface TeamResult {
  partner: string
  teamDay: boolean
  streak: number
  length: number | null
  finished: boolean
  bonus: number
}

export interface Goal {
  id: string
  title: string
  activity: string
  days: number
  deadline: number | null
  proof: 'never' | 'sometimes' | 'always'
  streak: number
  best: number
  scheduledToday: boolean
  doneToday: boolean
  proofRequired: boolean
  frozenToday: boolean
  lostStreak: number
  steps: string[]
  stepsDone: number
  remind: 'nag' | 'once'
  remindLead: number
  minsLeft: number | null
  team: Team | null
}

export interface CustomActivity {
  id: string
  name: string
  emoji: string
  anim: string
  color: string
}

export interface CheckinResult {
  streak: number
  best: number
  counts: boolean
  late: boolean
  milestone: number | null
  xp: number
  gems: number
  levelUp: boolean
  checkinId: string
  chest: ChestPrize | null
  teams: TeamResult[]
  user: User
}

export interface FriendGoal {
  id: string
  title: string
  activity: string
  teamed: boolean
  streak: number
  best: number
  doneToday: boolean
  scheduledToday: boolean
  minsLeft: number | null
}

export interface Friend {
  id: string
  name: string
  color: string
  level: number
  goals: FriendGoal[]
}

export interface FeedItem {
  id: string
  day: string
  streak: number
  title: string
  activity: string
  at: number
  user: { id: string; name: string; color: string; me: boolean }
  proof: { url: string; type: 'image' | 'video' } | null
  cheers: number
  cheered: boolean
}
