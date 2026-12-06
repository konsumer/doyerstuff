// Pure, timezone-aware scheduling / streak / nag logic. No I/O here so it is easy to test.

export type Proof = 'never' | 'sometimes' | 'always'

export interface GoalState {
  id: string
  title: string
  days: number // bitmask, bit 0 = Sunday
  deadline: number | null // minutes after local midnight, null = whenever today
  proof: Proof
  streak: number
  best: number
  last_done: string | null // YYYY-MM-DD (local)
  nag_day: string | null
  nag_slot: number | null
  frozen_day?: string | null
  missed_day?: string | null
  lost_streak?: number
  remind?: Remind
  remind_lead?: number
}

export interface LocalNow {
  day: string
  min: number
  dow: number
}

// how long before the deadline we start bugging (6h: a 10PM deadline starts at 4PM)
export const NAG_WINDOW = 360
// goals without a deadline get nagged as if due at 9:30PM, so nobody is woken at midnight
export const SOFT_DEADLINE = 21 * 60 + 30
// minutes-before-deadline when a nag goes out; denser as the deadline gets close
export const CHECKPOINTS = [360, 300, 240, 180, 120, 90, 60, 45, 30, 20, 10, 5]
export const MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365, 500, 1000]

// gem economy
export const START_GEMS = 25
export const FREEZE_PRICE = 50
export const MAX_FREEZES = 2
export const REPAIR_PRICE = 100
export const GEMS = { checkin: 5, offDay: 2, proof: 2, milestone: 25, levelUp: 20 }

const DOW = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 } as Record<string, number>

export function localNow(date: Date, tz: string): LocalNow {
  let parts: Intl.DateTimeFormatPart[]
  try {
    parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' }).formatToParts(date)
  } catch {
    return localNow(date, 'UTC')
  }
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]))
  return { day: `${p.year}-${p.month}-${p.day}`, min: (Number(p.hour) % 24) * 60 + Number(p.minute), dow: DOW[p.weekday] }
}

export function addDays(day: string, n: number): string {
  const d = new Date(day + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function dowOf(day: string): number {
  return new Date(day + 'T00:00:00Z').getUTCDay()
}

export function isScheduled(day: string, days: number): boolean {
  return (days & (1 << dowOf(day))) !== 0
}

export function prevScheduled(day: string, days: number): string | null {
  if (!days) return null
  for (let i = 1; i <= 7; i++) {
    const d = addDays(day, -i)
    if (isScheduled(d, days)) return d
  }
  return null
}

export function streakDeadline(g: Pick<GoalState, 'deadline'>): number {
  return g.deadline ?? 1440
}

// the streak as it really stands right now (stored value may be stale if they stopped opening the app)
export function effectiveStreak(g: GoalState, now: LocalNow): number {
  if (g.last_done === now.day) return g.streak
  if (isScheduled(now.day, g.days) && now.min >= streakDeadline(g)) return 0
  if (g.last_done && g.last_done === prevScheduled(now.day, g.days)) return g.streak
  return 0
}

export interface CheckinResult {
  streak: number
  best: number
  last_done: string | null
  counts: boolean // false for a bonus check-in on an unscheduled day
  late: boolean
  milestone: number | null
  xp: number
  gems: number
}

export function applyCheckin(g: GoalState, now: LocalNow, withProof: boolean): CheckinResult {
  const proofXp = withProof ? 5 : 0
  if (!isScheduled(now.day, g.days)) {
    const streak = effectiveStreak(g, now)
    return { streak, best: g.best, last_done: g.last_done, counts: false, late: false, milestone: null, xp: 5 + proofXp, gems: GEMS.offDay + (withProof ? GEMS.proof : 0) }
  }
  const late = g.deadline !== null && now.min >= g.deadline
  const alive = g.last_done !== null && g.last_done === prevScheduled(now.day, g.days)
  const streak = late ? 1 : (alive ? g.streak : 0) + 1
  const milestone = MILESTONES.includes(streak) ? streak : null
  const xp = 10 + proofXp + (late ? 0 : Math.min(streak, 20)) + (milestone ? 50 : 0)
  const gems = GEMS.checkin + (withProof ? GEMS.proof : 0) + (milestone ? GEMS.milestone : 0)
  return { streak, best: Math.max(g.best, streak), last_done: now.day, counts: true, late, milestone, xp, gems }
}

// the scheduled day whose miss just killed the streak
export function missedDay(g: GoalState, now: LocalNow): string | null {
  if (isScheduled(now.day, g.days) && now.min >= streakDeadline(g)) return now.day
  return prevScheduled(now.day, g.days)
}

export type LossOutcome = { kind: 'freeze'; day: string } | { kind: 'lost'; missed: string | null }

// called once the effective streak has dropped to 0 while a streak was stored
export function resolveLoss(g: GoalState, now: LocalNow, freezes: number): LossOutcome {
  const missed = missedDay(g, now)
  const wasAlive = missed !== null && g.last_done !== null && g.last_done === prevScheduled(missed, g.days)
  if (wasAlive && freezes > 0) return { kind: 'freeze', day: missed }
  return { kind: 'lost', missed: wasAlive ? missed : null }
}

export function canRepair(g: GoalState, now: LocalNow): boolean {
  if (!g.lost_streak || !g.missed_day) return false
  return g.missed_day === now.day || g.missed_day === prevScheduled(now.day, g.days)
}

export function repair(g: GoalState, now: LocalNow): Pick<GoalState, 'streak' | 'best' | 'last_done' | 'frozen_day'> {
  const lost = g.lost_streak ?? 0
  const missed = g.missed_day!
  // already checked in since the miss: stitch the old streak onto the new one
  if (g.last_done && g.last_done > missed && g.last_done === now.day) {
    const streak = lost + g.streak
    return { streak, best: Math.max(g.best, streak), last_done: g.last_done, frozen_day: missed }
  }
  return { streak: lost, best: Math.max(g.best, lost), last_done: missed, frozen_day: missed }
}

export function hash(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

export function proofRequired(g: Pick<GoalState, 'id' | 'proof'>, day: string): boolean {
  if (g.proof === 'always') return true
  if (g.proof === 'never') return false
  return hash(g.id + day) % 3 === 0
}

// 'nag' = escalating reminders through the afternoon; 'once' = one friendly heads-up shortly before the time
export type Remind = 'nag' | 'once'
export const LEADS = [5, 15, 30, 60]
export const DEFAULT_LEAD = 15

export interface NagDue {
  slot: number
  minsLeft: number
  level: number
  once?: boolean
}

export function nagLevel(minsLeft: number): number {
  if (minsLeft > 180) return 0
  if (minsLeft > 60) return 1
  if (minsLeft > 30) return 2
  if (minsLeft > 10) return 3
  return 4
}

export function nagDue(g: GoalState, now: LocalNow): NagDue | null {
  if (!isScheduled(now.day, g.days) || g.last_done === now.day) return null
  const due = g.deadline ?? SOFT_DEADLINE
  const minsLeft = due - now.min
  if (g.remind === 'once') {
    const lead = g.remind_lead ?? DEFAULT_LEAD
    if (minsLeft <= 0 || minsLeft > lead || g.nag_day === now.day) return null
    return { slot: lead, minsLeft, level: 1, once: true }
  }
  if (minsLeft <= 0 || minsLeft > NAG_WINDOW) return null
  const slot = Math.min(...CHECKPOINTS.filter((c) => c >= minsLeft))
  if (g.nag_day === now.day && g.nag_slot !== null && g.nag_slot <= slot) return null
  return { slot, minsLeft, level: nagLevel(minsLeft) }
}

export function levelFor(xp: number): { level: number; into: number; need: number } {
  const level = Math.floor(Math.sqrt(xp / 25)) + 1
  const base = 25 * (level - 1) ** 2
  const next = 25 * level ** 2
  return { level, into: xp - base, need: next - base }
}

function pick<T>(arr: T[], seed: number): T {
  return arr[seed % arr.length]
}

function mins(m: number): string {
  if (m >= 90) return `${Math.round(m / 60)} hours`
  if (m >= 60) return 'an hour'
  return `${m} minutes`
}

export function nagMessage(title: string, n: NagDue, streak: number, friend: string | null, seed: number): { title: string; body: string } {
  const t = title.trim()
  if (n.once) {
    const keep = streak > 0 ? ` Keep that ${streak}-day streak going 🔥` : ''
    const options: Array<[string, string]> = [
      ['⏰ Heads up!', `Time to ${t} in ${mins(n.minsLeft)}.${keep}`],
      ['🐤 Friendly reminder', `Don't forget to ${t}. ${mins(n.minsLeft)} to go.${keep}`],
      [friend ? `${friend} is counting on you` : 'Just a little nudge', `${t}, coming up in ${mins(n.minsLeft)}.${keep}`]
    ]
    const [a, b] = pick(options, seed)
    return { title: a, body: b }
  }
  const s = streak > 0 ? `${streak}-day streak` : 'streak'
  const left = mins(n.minsLeft)
  const byLevel: Array<Array<[string, string]>> = [
    [
      ['Hey you! 👋', `Got a sec to ${t} today?`],
      ['Psst… 🐤', `${t}? Your future self says thanks.`],
      ['Tiny reminder', `Today is a great day to ${t}.`]
    ],
    [
      [`Your ${s} is waiting 🔥`, `Don't forget to ${t}. ${left} left.`],
      ['Still waiting… 🥺', `I keep looking at the clock. ${t}?`],
      ['Doy here again', `It only counts if you ${t}. ${left} to go.`]
    ],
    [
      [friend ? `Don't let ${friend} down! 😤` : 'Come on! 😤', `${t}. Only ${left} left.`],
      ['This is getting serious 😬', `${left} left to ${t}. Don't make me sad.`],
      [friend ? `${friend} is watching 👀` : 'I am watching 👀', `${t}. Clock is ticking: ${left}.`]
    ],
    [
      ['⚠️ Streak in danger', `If you don't ${t} in the next ${left}, you will lose your ${s}!`],
      [friend ? `${friend} believes in you. Do you?` : 'I believe in you. Do you?', `${left} left to ${t}. GO GO GO.`],
      ['😠 Doy is NOT happy', `${t}. ${left}. You know what to do.`]
    ],
    [
      ['🚨🚨🚨', `${left.toUpperCase()}. ${t.toUpperCase()}. NOW.`],
      ['LAST CHANCE 😭', `Your ${s} dies in ${left}. ${t}!!!`],
      [friend ? `${friend} will see if you lose it 😱` : 'Everyone will see 😱', `${left} left. ${t}. PLEASE.`]
    ]
  ]
  const [title2, body] = pick(byLevel[n.level], seed)
  return { title: title2, body }
}

export function lostMessage(title: string, streak: number, repairable: boolean): { title: string; body: string } {
  if (repairable) return { title: 'Your streak broke 😭', body: `You lost your ${streak}-day streak for "${title}". Quick, repair it with 💎${REPAIR_PRICE} before it's gone for good!` }
  return { title: 'Your streak is gone 😭', body: `You lost your ${streak}-day streak for "${title}". Tomorrow we start again. I'll be here.` }
}

export function freezeMessage(title: string, streak: number, left: number): { title: string; body: string } {
  return { title: '🧊 Streak freeze used!', body: `You missed "${title}", but your ${streak}-day streak is safe. ${left ? `${left} freeze left.` : 'That was your last freeze!'}` }
}
