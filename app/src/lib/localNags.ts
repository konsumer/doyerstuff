import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'
import type { Goal } from './api'

// Native only: the phone schedules its own nags, so they fire on time with no network and no push service.
// Mirrors the server (api/src/logic.ts): escalating checkpoints before the deadline, or one heads-up for "just once".
// Re-planned every time goals load, so checking in cancels the rest of today's nags.

const SOFT_DEADLINE = 21 * 60 + 30
const CHECKPOINTS = [360, 240, 180, 120, 60, 30, 10, 5]
const DAYS_AHEAD = 7
const MAX = 60 // iOS keeps at most 64 pending notifications per app

export const NAG_CHANNEL = 'nags'
export const BUDDY_CHANNEL = 'buddies'

// Android groups notifications into channels (users can tune each in settings). Some hosts (Expo Go) can fail here;
// then we just use the default channel rather than block reminders.
let channelsOk = false

export async function setupChannels(): Promise<boolean> {
  if (Platform.OS !== 'android') return false
  try {
    await Notifications.setNotificationChannelAsync(NAG_CHANNEL, { name: 'Reminders', importance: Notifications.AndroidImportance.HIGH, vibrationPattern: [0, 250, 150, 250], lightColor: '#FF8A1F' })
    await Notifications.setNotificationChannelAsync(BUDDY_CHANNEL, { name: 'Buddies', importance: Notifications.AndroidImportance.DEFAULT })
    channelsOk = true
  } catch (e) {
    console.warn('notification channels unavailable, using the default one', e)
  }
  return channelsOk
}

function level(minsLeft: number) {
  return minsLeft > 180 ? 0 : minsLeft > 60 ? 1 : minsLeft > 30 ? 2 : minsLeft > 10 ? 3 : 4
}

function mins(m: number) {
  if (m >= 90) return `${Math.round(m / 60)} hours`
  if (m >= 60) return 'an hour'
  return `${m} minutes`
}

function message(g: Goal, minsLeft: number, seed: number): { title: string; body: string } {
  const t = g.title.trim()
  const left = mins(minsLeft)
  const partner = g.team?.status === 'active' ? g.team.partner.name : null
  const s = g.streak > 0 ? `${g.streak}-day streak` : 'streak'
  if (g.remind === 'once') return partner ? { title: `⏰ You and ${partner}`, body: `Time to ${t} in ${left}. Don't let ${partner} down!` } : { title: '⏰ Heads up!', body: `Time to ${t} in ${left}.${g.streak > 0 ? ` Keep that ${s} going 🔥` : ''}` }
  const byLevel: Array<Array<[string, string]>> = [
    [
      ['Hey you! 👋', `Got a sec to ${t} today?`],
      ['Psst… 🐤', `${t}? Your future self says thanks.`]
    ],
    [
      [`Your ${s} is waiting 🔥`, `Don't forget to ${t}. ${left} left.`],
      ['Still waiting… 🥺', `I keep looking at the clock. ${t}?`]
    ],
    [
      [partner ? `Don't let ${partner} down! 😤` : 'Come on! 😤', `${t}. Only ${left} left.`],
      ['This is getting serious 😬', `${left} left to ${t}. Don't make me sad.`]
    ],
    [
      ['⚠️ Streak in danger', `If you don't ${t} in the next ${left}, you will lose your ${s}!`],
      [partner ? `${partner} is counting on you` : 'I believe in you. Do you?', `${left} left to ${t}. GO GO GO.`]
    ],
    [
      ['🚨🚨🚨', `${left.toUpperCase()}. ${t.toUpperCase()}. NOW.`],
      ['LAST CHANCE 😭', `Your ${s} dies in ${left}. ${t}!!!`]
    ]
  ]
  const opts = byLevel[level(minsLeft)]
  const [title, body] = opts[seed % opts.length]
  return { title, body }
}

function plan(goals: Goal[], now = new Date()) {
  const out: Array<{ at: Date; goal: Goal; minsLeft: number }> = []
  for (const g of goals) {
    for (let d = 0; d < DAYS_AHEAD; d++) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d)
      if (!(g.days & (1 << day.getDay()))) continue
      if (d === 0 && (g.doneToday || g.frozenToday)) continue
      const due = g.deadline ?? SOFT_DEADLINE
      const slots = g.remind === 'once' ? [g.remindLead] : CHECKPOINTS
      for (const before of slots) {
        const at = new Date(day.getTime() + (due - before) * 60_000)
        if (at > now) out.push({ at, goal: g, minsLeft: before })
      }
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, MAX)
}

let running: Promise<void> | null = null

export function scheduleNags(goals: Goal[]): Promise<void> {
  if (Platform.OS === 'web') return Promise.resolve()
  // serialize: overlapping loads would otherwise interleave cancel + schedule
  const next = (running ?? Promise.resolve()).then(() => reschedule(goals)).catch(() => {})
  running = next
  return next
}

async function reschedule(goals: Goal[]) {
  const perm = await Notifications.getPermissionsAsync()
  if (!perm.granted) return
  if (!channelsOk) await setupChannels()
  await Notifications.cancelAllScheduledNotificationsAsync()
  for (const n of plan(goals)) {
    const msg = message(n.goal, n.minsLeft, n.at.getDate() + n.minsLeft)
    await Notifications.scheduleNotificationAsync({
      content: { ...msg, sound: 'default', data: { url: `/?goal=${n.goal.id}` } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at, ...(channelsOk ? { channelId: NAG_CHANNEL } : {}) }
    })
  }
}

// fires a nag through the same on-device path real nags use (no server/Firebase needed)
export async function testNag(): Promise<void> {
  if (!channelsOk) await setupChannels()
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Hi from Doy! 🐤', body: "This is what it looks like when I bug you. You'll be hearing from me 😉", data: { url: '/' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 3, ...(channelsOk ? { channelId: NAG_CHANNEL } : {}) }
  })
}
