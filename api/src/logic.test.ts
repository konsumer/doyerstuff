import { describe, expect, it } from 'vitest'
import { applyCheckin, canRepair, effectiveStreak, repair, resolveLoss, levelFor, localNow, nagDue, nagMessage, prevScheduled, proofRequired, rollChest, teamBroken, teamCheckin, teamNag, CHEST_EVERY, type GoalState, type LocalNow, type TeamState } from './logic'

const EVERY = 127
const WEEKDAYS = 0b0111110

function goal(over: Partial<GoalState> = {}): GoalState {
  return { id: 'g1', title: 'practice your drum fundamentals', days: EVERY, deadline: 22 * 60, proof: 'never', streak: 0, best: 0, last_done: null, nag_day: null, nag_slot: null, ...over }
}

function at(day: string, hh: number, mm = 0): LocalNow {
  return { day, min: hh * 60 + mm, dow: new Date(day + 'T00:00:00Z').getUTCDay() }
}

describe('localNow', () => {
  it('converts to the user timezone', () => {
    const n = localNow(new Date('2026-12-05T03:30:00Z'), 'America/Los_Angeles')
    expect(n.day).toBe('2026-12-04')
    expect(n.min).toBe(19 * 60 + 30)
    expect(n.dow).toBe(5)
  })
  it('falls back to UTC for a bad zone', () => {
    expect(localNow(new Date('2026-12-05T03:30:00Z'), 'Not/AZone').day).toBe('2026-12-05')
  })
})

describe('schedule', () => {
  it('finds the previous scheduled day', () => {
    // 2026-12-07 is a Monday; previous weekday is Friday the 4th
    expect(prevScheduled('2026-12-07', WEEKDAYS)).toBe('2026-12-04')
    expect(prevScheduled('2026-12-07', EVERY)).toBe('2026-12-06')
  })
})

describe('streaks', () => {
  it('extends a streak done yesterday', () => {
    const g = goal({ streak: 4, best: 4, last_done: '2026-12-04' })
    const r = applyCheckin(g, at('2026-12-05', 18), false)
    expect(r.streak).toBe(5)
    expect(r.best).toBe(5)
    expect(r.counts).toBe(true)
  })
  it('restarts after a gap', () => {
    const g = goal({ streak: 9, best: 9, last_done: '2026-12-01' })
    expect(applyCheckin(g, at('2026-12-05', 18), false).streak).toBe(1)
  })
  it('a late check-in starts fresh', () => {
    const g = goal({ streak: 9, best: 9, last_done: '2026-12-04' })
    const r = applyCheckin(g, at('2026-12-05', 22, 5), false)
    expect(r.late).toBe(true)
    expect(r.streak).toBe(1)
  })
  it('weekend does not break a weekday streak', () => {
    const g = goal({ days: WEEKDAYS, streak: 5, last_done: '2026-12-04' })
    expect(effectiveStreak(g, at('2026-12-06', 12))).toBe(5)
    expect(applyCheckin(g, at('2026-12-07', 12), false).streak).toBe(6)
  })
  it('bonus check-in on an off day keeps the streak untouched', () => {
    const g = goal({ days: WEEKDAYS, streak: 5, last_done: '2026-12-04' })
    const r = applyCheckin(g, at('2026-12-05', 12), true)
    expect(r.counts).toBe(false)
    expect(r.last_done).toBe('2026-12-04')
    expect(r.streak).toBe(5)
  })
  it('streak is lost once the deadline passes', () => {
    const g = goal({ streak: 5, last_done: '2026-12-04' })
    expect(effectiveStreak(g, at('2026-12-05', 21, 59))).toBe(5)
    expect(effectiveStreak(g, at('2026-12-05', 22))).toBe(0)
  })
  it('flags milestones', () => {
    const g = goal({ streak: 6, last_done: '2026-12-04' })
    const r = applyCheckin(g, at('2026-12-05', 12), false)
    expect(r.milestone).toBe(7)
    expect(r.xp).toBeGreaterThan(50)
  })
})

describe('nagging', () => {
  it('stays quiet before the window', () => {
    expect(nagDue(goal(), at('2026-12-05', 15, 59))).toBeNull()
  })
  it('starts 6h before a 10PM deadline', () => {
    const n = nagDue(goal(), at('2026-12-05', 16))
    expect(n?.slot).toBe(360)
    expect(n?.level).toBe(0)
  })
  it('does not repeat a slot already sent', () => {
    expect(nagDue(goal({ nag_day: '2026-12-05', nag_slot: 360 }), at('2026-12-05', 16, 30))).toBeNull()
    expect(nagDue(goal({ nag_day: '2026-12-05', nag_slot: 360 }), at('2026-12-05', 17))?.slot).toBe(300)
  })
  it('gets more insistent near the deadline', () => {
    const n = nagDue(goal({ nag_day: '2026-12-05', nag_slot: 20 }), at('2026-12-05', 21, 50))
    expect(n?.slot).toBe(10)
    expect(n?.level).toBe(4)
  })
  it('stops once done', () => {
    expect(nagDue(goal({ last_done: '2026-12-05' }), at('2026-12-05', 21))).toBeNull()
  })
  it('uses a soft evening deadline when none is set', () => {
    expect(nagDue(goal({ deadline: null }), at('2026-12-05', 22))).toBeNull()
    expect(nagDue(goal({ deadline: null }), at('2026-12-05', 21))?.slot).toBe(30)
  })
  it('mentions friends', () => {
    const m = nagMessage('practice your drum fundamentals', { slot: 45, minsLeft: 40, level: 2 }, 3, 'Josh', 0)
    expect(m.title).toContain('Josh')
  })
})

describe('misc', () => {
  it('proof sometimes is deterministic per day', () => {
    const g = { id: 'abc', proof: 'sometimes' as const }
    expect(proofRequired(g, '2026-12-05')).toBe(proofRequired(g, '2026-12-05'))
    const hits = Array.from({ length: 300 }, (_, i) => proofRequired(g, `d${i}`)).filter(Boolean).length
    expect(hits).toBeGreaterThan(60)
    expect(hits).toBeLessThan(140)
  })
  it('levels', () => {
    expect(levelFor(0)).toEqual({ level: 1, into: 0, need: 25 })
    expect(levelFor(30).level).toBe(2)
  })
})

describe('freezes and repairs', () => {
  it('uses a freeze for a deadline miss today', () => {
    const g = goal({ streak: 8, last_done: '2026-12-04' })
    const now = at('2026-12-05', 22, 5)
    expect(resolveLoss(g, now, 1)).toEqual({ kind: 'freeze', day: '2026-12-05' })
    // after freezing, last_done = missed day, so tomorrow the streak is still alive
    const frozen = { ...g, last_done: '2026-12-05' }
    expect(effectiveStreak(frozen, at('2026-12-06', 12))).toBe(8)
    expect(applyCheckin(frozen, at('2026-12-06', 12), false).streak).toBe(9)
  })
  it('uses a freeze for a no-deadline miss detected after midnight', () => {
    const g = goal({ deadline: null, streak: 3, last_done: '2026-12-03' })
    expect(resolveLoss(g, at('2026-12-05', 0, 5), 2)).toEqual({ kind: 'freeze', day: '2026-12-04' })
  })
  it('loses without freezes, and can repair within the window', () => {
    const g = goal({ streak: 8, last_done: '2026-12-04' })
    const out = resolveLoss(g, at('2026-12-05', 22, 5), 0)
    expect(out).toEqual({ kind: 'lost', missed: '2026-12-05' })
    const lost = { ...g, streak: 0, lost_streak: 8, missed_day: '2026-12-05' }
    expect(canRepair(lost, at('2026-12-06', 9))).toBe(true)
    expect(canRepair(lost, at('2026-12-07', 9))).toBe(false)
    const fixed = repair(lost, at('2026-12-06', 9))
    expect(fixed.streak).toBe(8)
    expect(applyCheckin({ ...lost, ...fixed }, at('2026-12-06', 12), false).streak).toBe(9)
  })
  it('repair stitches onto a fresh check-in', () => {
    const lost = goal({ streak: 1, last_done: '2026-12-06', lost_streak: 8, missed_day: '2026-12-05' })
    expect(repair(lost, at('2026-12-06', 15)).streak).toBe(9)
  })
  it('nothing to freeze if the streak was already dead', () => {
    const g = goal({ streak: 8, last_done: '2026-12-01' })
    expect(resolveLoss(g, at('2026-12-05', 12), 2)).toEqual({ kind: 'lost', missed: null })
  })
})

describe('one-shot reminders', () => {
  const bed = (over: Partial<GoalState> = {}) => goal({ title: 'get in bed on time', deadline: 23 * 60, remind: 'once', remind_lead: 15, ...over })
  it('stays quiet all afternoon', () => {
    expect(nagDue(bed(), at('2026-12-05', 17))).toBeNull()
    expect(nagDue(bed(), at('2026-12-05', 22, 44))).toBeNull()
  })
  it('sends exactly one reminder near the time', () => {
    const n = nagDue(bed(), at('2026-12-05', 22, 45))
    expect(n?.once).toBe(true)
    expect(nagDue(bed({ nag_day: '2026-12-05', nag_slot: 15 }), at('2026-12-05', 22, 55))).toBeNull()
  })
  it('respects the chosen lead time', () => {
    expect(nagDue(bed({ remind_lead: 60 }), at('2026-12-05', 22, 5))?.once).toBe(true)
  })
  it('uses the soft evening time without a deadline', () => {
    expect(nagDue(bed({ deadline: null }), at('2026-12-05', 21, 20))?.once).toBe(true)
  })
  it('reads friendly', () => {
    const m = nagMessage('get in bed on time', { slot: 15, minsLeft: 15, level: 1, once: true }, 4, null, 0)
    expect(m.body).toContain('15 minutes')
    expect(m.title).not.toContain('🚨')
  })
})

describe('team-ups', () => {
  const team = (over: Partial<TeamState> = {}): TeamState => ({ days: 127, streak: 0, best: 0, last_day: null, length: null, a_day: null, b_day: null, start_day: '2026-12-01', ...over })
  it('counts a team day only when both did it', () => {
    const one = teamCheckin(team(), 'a', '2026-12-05')
    expect(one.teamDay).toBe(false)
    const both = teamCheckin({ ...team(), ...one }, 'b', '2026-12-05')
    expect(both).toMatchObject({ teamDay: true, streak: 1, last_day: '2026-12-05' })
  })
  it('extends on consecutive days and resets after a gap', () => {
    const t = team({ streak: 3, best: 3, last_day: '2026-12-04', a_day: '2026-12-05' })
    expect(teamCheckin(t, 'b', '2026-12-05').streak).toBe(4)
    expect(teamCheckin({ ...t, last_day: '2026-12-02' }, 'b', '2026-12-05').streak).toBe(1)
  })
  it('finishes a challenge', () => {
    const t = team({ length: 7, streak: 6, best: 6, last_day: '2026-12-04', a_day: '2026-12-05' })
    expect(teamCheckin(t, 'b', '2026-12-05').finished).toBe(true)
  })
  it('notices a missed day', () => {
    expect(teamBroken(team({ streak: 2, last_day: '2026-12-04' }), '2026-12-05')).toBe(false)
    expect(teamBroken(team({ streak: 2, last_day: '2026-12-03' }), '2026-12-05')).toBe(true)
    expect(teamBroken(team({ length: 7, start_day: '2026-12-04' }), '2026-12-05')).toBe(true)
    expect(teamBroken(team({ length: 7, start_day: '2026-12-05' }), '2026-12-05')).toBe(false)
  })
  it('names the partner in nags', () => {
    const n = { slot: 30, minsLeft: 30, level: 2 }
    const m = teamNag('practice drums', n, 'Josh', true, 3, 0)
    expect(m.title + m.body).toContain('Josh')
  })
})

describe('treasure chests', () => {
  it('rolls from the whole table', () => {
    expect(rollChest(0)).toMatchObject({ gems: 10, rarity: 'common' })
    expect(rollChest(0.999).rarity).toBe('legendary')
    expect(rollChest(0.999, true).gems).toBe(250)
    expect(CHEST_EVERY).toBeGreaterThan(1)
  })
  it('pays out sensibly on average', () => {
    let gems = 0
    for (let i = 0; i < 1000; i++) gems += rollChest(i / 1000).gems
    expect(gems / 1000).toBeGreaterThan(15)
    expect(gems / 1000).toBeLessThan(40)
  })
})
