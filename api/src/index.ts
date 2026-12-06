import { Hono } from 'hono'
import { cors } from 'hono/cors'
import type { Env } from './env'
import { applyCheckin, canRepair, CHEST_EVERY, DEFAULT_LEAD, LEADS, rollChest, TEAM_GEMS, TEAM_LENGTHS, teamBroken, teamCheckin, teamNag, teamPrize, type ChestPrize, type TeamState, effectiveStreak, FREEZE_PRICE, freezeMessage, GEMS, isScheduled, levelFor, localNow, lostMessage, MAX_FREEZES, nagDue, nagMessage, proofRequired, repair, REPAIR_PRICE, resolveLoss, START_GEMS, streakDeadline, type GoalState, type LocalNow, type Proof } from './logic'
import { emit, inbox, tokenFromProtocol, type Scope } from './live'
import { pushReport, pushToUser } from './push'

interface User {
  id: string
  name: string
  color: string
  tz: string
  friend_code: string
  xp: number
  gems: number
  freezes: number
  chest_progress?: number
}

interface TeamRow extends TeamState {
  id: string
  a_user: string
  a_goal: string
  b_user: string
  b_goal: string
  status: 'pending' | 'active' | 'done' | 'failed' | 'ended' | 'declined'
  created_at: number
}

type TeamWithPartner = TeamRow & { partner_id: string; partner_name: string; partner_color: string }

interface GoalRow extends GoalState {
  user_id: string
  activity: string
  lost_day: string | null
  steps: string | null
  steps_day: string | null
  steps_done: number
  archived: number
  created_at: number
}

type App = { Bindings: Env; Variables: { user: User } }

const app = new Hono<App>()
const MAX_PROOF = 25 * 1024 * 1024
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const ANIMS = ['bounce', 'drum', 'strum', 'run', 'float', 'lift', 'read', 'wiggle', 'wear', 'clean', 'cook']
const MAX_STEPS = 12

app.use('/api/*', cors())

async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function randomCode(n = 6): string {
  const bytes = crypto.getRandomValues(new Uint8Array(n))
  return [...bytes].map((b) => CODE_CHARS[b % CODE_CHARS.length]).join('')
}

function clean(s: unknown, max: number): string {
  return String(s ?? '')
    .trim()
    .slice(0, max)
}

function publicUser(u: User) {
  return { id: u.id, name: u.name, color: u.color, tz: u.tz, friendCode: u.friend_code, xp: u.xp, level: levelFor(u.xp), gems: u.gems, freezes: u.freezes, chestProgress: u.chest_progress ?? 0, chestEvery: CHEST_EVERY }
}

// ---- team-up helpers ----

async function myTeams(env: Env, userId: string): Promise<TeamWithPartner[]> {
  const { results } = await env.DB.prepare(
    `SELECT t.*, p.id AS partner_id, p.name AS partner_name, p.color AS partner_color FROM teams t
     JOIN users p ON p.id = CASE WHEN t.a_user = ? THEN t.b_user ELSE t.a_user END
     WHERE (t.a_user = ? OR t.b_user = ?) AND t.status IN ('pending', 'active') ORDER BY t.created_at`
  )
    .bind(userId, userId, userId)
    .all<TeamWithPartner>()
  return results
}

function teamView(t: TeamWithPartner, userId: string, day: string) {
  const mine = t.a_user === userId ? 'a' : 'b'
  return {
    id: t.id,
    status: t.status,
    incoming: t.status === 'pending' && mine === 'b',
    length: t.length,
    streak: t.status === 'active' && teamBroken(t, day) ? 0 : t.streak,
    best: t.best,
    partner: { id: t.partner_id, name: t.partner_name, color: t.partner_color },
    myGoal: mine === 'a' ? t.a_goal : t.b_goal,
    partnerGoal: mine === 'a' ? t.b_goal : t.a_goal,
    meDone: (mine === 'a' ? t.a_day : t.b_day) === day,
    partnerDone: (mine === 'a' ? t.b_day : t.a_day) === day
  }
}

function randomUnit() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32
}

// a chest prize as a change to gems/freezes (a freeze you can't hold becomes its price in gems)
function chestPayout(prize: ChestPrize, freezes: number) {
  const freeze = prize.freeze && freezes < MAX_FREEZES ? 1 : 0
  return { gems: prize.gems + (prize.freeze && !freeze ? FREEZE_PRICE : 0), freezes: freeze }
}

function goalView(g: GoalRow, now: LocalNow) {
  const scheduledToday = isScheduled(now.day, g.days)
  const frozenToday = g.frozen_day === now.day && g.last_done === now.day
  const doneToday = g.last_done === now.day && !frozenToday
  const deadline = streakDeadline(g)
  return {
    id: g.id,
    title: g.title,
    activity: g.activity,
    days: g.days,
    deadline: g.deadline,
    proof: g.proof,
    streak: effectiveStreak(g, now),
    best: g.best,
    scheduledToday,
    doneToday,
    proofRequired: proofRequired(g, now.day),
    remind: g.remind ?? 'nag',
    remindLead: g.remind_lead ?? DEFAULT_LEAD,
    steps: parseSteps(g.steps),
    stepsDone: g.steps_day === now.day ? g.steps_done : 0,
    frozenToday,
    lostStreak: canRepair(g, now) ? (g.lost_streak ?? 0) : 0,
    minsLeft: scheduledToday && g.last_done !== now.day ? Math.max(0, deadline - now.min) : null
  }
}

// ---- auth ----

app.post('/api/signup', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const name = clean(body.name, 30) || 'Friend'
  const token = randomCode(8) + '-' + crypto.randomUUID()
  const user: User = { id: crypto.randomUUID(), name, color: clean(body.color, 9) || '#FF9F1C', tz: clean(body.tz, 64) || 'UTC', friend_code: randomCode(), xp: 0, gems: START_GEMS, freezes: 0 }
  await c.env.DB.prepare('INSERT INTO users (id, token_hash, name, color, tz, friend_code, xp, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)')
    .bind(user.id, await sha256(token), user.name, user.color, user.tz, user.friend_code, Date.now())
    .run()
  return c.json({ token, user: publicUser(user) })
})

app.get('/api/config', (c) => c.json({ vapidPublicKey: c.env.VAPID_PUBLIC ?? null, prices: { freeze: FREEZE_PRICE, repair: REPAIR_PRICE }, maxFreezes: MAX_FREEZES, gems: GEMS, chestEvery: CHEST_EVERY, team: { lengths: TEAM_LENGTHS, gemsPerDay: TEAM_GEMS, prizePerDay: teamPrize(1) } }))

// which screens a successful change touches, so the user's other devices can refresh them
const SYNC_SCOPES: Array<[string, Scope[]]> = [
  ['/api/goals', ['today', 'me', 'feed']],
  ['/api/shop', ['today', 'me']],
  ['/api/me', ['today', 'me']],
  ['/api/activities', ['today', 'me']],
  ['/api/friends', ['friends', 'feed']],
  ['/api/cheers', ['feed']],
  ['/api/teams', ['today', 'friends']]
]

app.use('/api/*', async (c, next) => {
  const auth = c.req.header('authorization') ?? ''
  const token = auth.replace(/^Bearer\s+/i, '').trim() || tokenFromProtocol(c.req.header('sec-websocket-protocol'))
  if (!token) return c.json({ error: 'unauthorized' }, 401)
  const user = await c.env.DB.prepare('SELECT id, name, color, tz, friend_code, xp, gems, freezes, chest_progress FROM users WHERE token_hash = ?')
    .bind(await sha256(token))
    .first<User>()
  if (!user) return c.json({ error: 'unauthorized' }, 401)
  c.set('user', user)
  await next()
  if (c.req.method !== 'GET' && c.res.ok) {
    const scopes = SYNC_SCOPES.find(([prefix]) => c.req.path.startsWith(prefix))?.[1]
    if (scopes) c.executionCtx.waitUntil(emit(c.env, user.id, { type: 'sync', scopes, from: c.req.header('x-doyer-client') }))
  }
})

// live updates: the app opens a websocket here and the user's Inbox durable object pushes events down it
app.get('/api/live', async (c) => {
  if (c.req.header('upgrade')?.toLowerCase() !== 'websocket') return c.json({ error: 'expected a websocket' }, 426)
  return inbox(c.env, c.get('user').id).fetch(c.req.raw)
})

// ---- me ----

app.get('/api/me', (c) => c.json({ user: publicUser(c.get('user')) }))

app.patch('/api/me', async (c) => {
  const u = c.get('user')
  const body = await c.req.json().catch(() => ({}))
  const name = clean(body.name, 30) || u.name
  const color = clean(body.color, 9) || u.color
  const tz = clean(body.tz, 64) || u.tz
  await c.env.DB.prepare('UPDATE users SET name = ?, color = ?, tz = ? WHERE id = ?').bind(name, color, tz, u.id).run()
  return c.json({ user: publicUser({ ...u, name, color, tz }) })
})

app.delete('/api/me', async (c) => {
  const u = c.get('user')
  const { results } = await c.env.DB.prepare('SELECT proof_key FROM checkins WHERE user_id = ? AND proof_key IS NOT NULL').bind(u.id).all<{ proof_key: string }>()
  if (results.length) await c.env.PROOFS.delete(results.map((r) => r.proof_key))
  await c.env.DB.batch([c.env.DB.prepare('DELETE FROM friends WHERE friend_id = ?').bind(u.id), c.env.DB.prepare('DELETE FROM teams WHERE a_user = ? OR b_user = ?').bind(u.id, u.id), c.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(u.id)])
  return c.json({ ok: true })
})

// ---- push subscriptions ----

app.post('/api/push', async (c) => {
  const u = c.get('user')
  const body = await c.req.json().catch(() => ({}))
  const kind = body.kind === 'expo' ? 'expo' : 'web'
  const endpoint = clean(body.endpoint, 1000)
  if (!endpoint) return c.json({ error: 'endpoint required' }, 400)
  await c.env.DB.prepare('INSERT INTO push_subs (id, user_id, kind, endpoint, p256dh, auth, local_nags, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, local_nags = excluded.local_nags')
    .bind(crypto.randomUUID(), u.id, kind, endpoint, body.keys?.p256dh ?? null, body.keys?.auth ?? null, body.localNags ? 1 : 0, Date.now())
    .run()
  return c.json({ ok: true })
})

app.delete('/api/push', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  await c.env.DB.prepare('DELETE FROM push_subs WHERE user_id = ? AND endpoint = ?').bind(c.get('user').id, clean(body.endpoint, 1000)).run()
  return c.json({ ok: true })
})

app.post('/api/push/test', async (c) => {
  const u = c.get('user')
  const r = await pushReport(c.env, u.id, { title: 'Hi from Doy! 🐤', body: "This is what it looks like when I bug you. You'll be hearing from me 😉", url: '/', tag: 'test' })
  return c.json(r)
})

// ---- goals ----

async function loadGoals(env: Env, userId: string): Promise<GoalRow[]> {
  const { results } = await env.DB.prepare('SELECT * FROM goals WHERE user_id = ? AND archived = 0 ORDER BY created_at').bind(userId).all<GoalRow>()
  return results
}

function parseSteps(raw: string | null): string[] {
  try {
    const v = JSON.parse(raw ?? '[]')
    return Array.isArray(v) ? v.map(String) : []
  } catch {
    return []
  }
}

// steps still unchecked today, for nag messages
function stepsLeft(g: GoalRow, day: string): string[] {
  const done = g.steps_day === day ? g.steps_done : 0
  return parseSteps(g.steps).filter((_, i) => !(done & (1 << i)))
}

function parseGoal(body: any) {
  const days = Number.isInteger(body.days) && body.days > 0 && body.days < 128 ? body.days : 127
  const deadline = body.deadline === null || body.deadline === undefined ? null : Math.max(0, Math.min(1439, Math.round(Number(body.deadline)) || 0))
  const proof: Proof = ['never', 'sometimes', 'always'].includes(body.proof) ? body.proof : 'never'
  const steps = Array.isArray(body.steps)
    ? body.steps
        .map((x: unknown) => clean(x, 40))
        .filter(Boolean)
        .slice(0, MAX_STEPS)
    : []
  const remind = body.remind === 'once' ? 'once' : 'nag'
  const remindLead = LEADS.includes(body.remindLead) ? body.remindLead : DEFAULT_LEAD
  return { title: clean(body.title, 80), activity: clean(body.activity, 64) || 'custom', days, deadline, proof, steps: steps.length ? JSON.stringify(steps) : null, remind, remindLead }
}

app.get('/api/today', async (c) => {
  const u = c.get('user')
  const now = localNow(new Date(), u.tz)
  const goals = await loadGoals(c.env, u.id)
  const teams = (await myTeams(c.env, u.id)).map((t) => teamView(t, u.id, now.day))
  const invites = teams.filter((t) => t.incoming).map((t) => ({ ...t, goalTitle: goals.find((g) => g.id === t.myGoal)?.title ?? '' }))
  return c.json({
    user: publicUser(u),
    now,
    invites,
    goals: goals.map((g) => ({ ...goalView(g, now), team: teams.find((t) => t.myGoal === g.id && !t.incoming) ?? null }))
  })
})

app.post('/api/goals', async (c) => {
  const u = c.get('user')
  const g = parseGoal(await c.req.json().catch(() => ({})))
  if (!g.title) return c.json({ error: 'title required' }, 400)
  const id = crypto.randomUUID()
  await c.env.DB.prepare('INSERT INTO goals (id, user_id, title, activity, days, deadline, proof, steps, remind, remind_lead, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(id, u.id, g.title, g.activity, g.days, g.deadline, g.proof, g.steps, g.remind, g.remindLead, Date.now()).run()
  return c.json({ id })
})

app.patch('/api/goals/:id', async (c) => {
  const u = c.get('user')
  const g = parseGoal(await c.req.json().catch(() => ({})))
  if (!g.title) return c.json({ error: 'title required' }, 400)
  const r = await c.env.DB.prepare('UPDATE goals SET title = ?, activity = ?, days = ?, deadline = ?, proof = ?, steps = ?, steps_done = 0, remind = ?, remind_lead = ? WHERE id = ? AND user_id = ?').bind(g.title, g.activity, g.days, g.deadline, g.proof, g.steps, g.remind, g.remindLead, c.req.param('id'), u.id).run()
  return r.meta.changes ? c.json({ ok: true }) : c.json({ error: 'not found' }, 404)
})

app.delete('/api/goals/:id', async (c) => {
  const u = c.get('user')
  const id = c.req.param('id')
  const r = await c.env.DB.prepare('UPDATE goals SET archived = 1 WHERE id = ? AND user_id = ?').bind(id, u.id).run()
  if (r.meta.changes) {
    for (const t of (await myTeams(c.env, u.id)).filter((t) => t.a_goal === id || t.b_goal === id)) {
      await c.env.DB.prepare("UPDATE teams SET status = 'ended' WHERE id = ?").bind(t.id).run()
      c.executionCtx.waitUntil(emit(c.env, t.partner_id, { type: 'sync', scopes: ['today', 'friends'], text: t.status === 'active' ? `${u.name} ended your team-up 💔` : undefined, url: '/' }))
    }
  }
  return c.json({ ok: true })
})

// tick off checklist items for today (bitmask of done steps)
app.post('/api/goals/:id/steps', async (c) => {
  const u = c.get('user')
  const body = await c.req.json().catch(() => ({}))
  const done = Number.isInteger(body.done) ? body.done & ((1 << MAX_STEPS) - 1) : 0
  const now = localNow(new Date(), u.tz)
  const r = await c.env.DB.prepare('UPDATE goals SET steps_day = ?, steps_done = ? WHERE id = ? AND user_id = ?').bind(now.day, done, c.req.param('id'), u.id).run()
  return r.meta.changes ? c.json({ ok: true }) : c.json({ error: 'not found' }, 404)
})

app.post('/api/goals/:id/checkin', async (c) => {
  const u = c.get('user')
  const g = await c.env.DB.prepare('SELECT * FROM goals WHERE id = ? AND user_id = ? AND archived = 0').bind(c.req.param('id'), u.id).first<GoalRow>()
  if (!g) return c.json({ error: 'not found' }, 404)
  const now = localNow(new Date(), u.tz)
  if (g.last_done === now.day) return c.json({ error: 'already done today' }, 409)
  const existing = await c.env.DB.prepare('SELECT id FROM checkins WHERE goal_id = ? AND day = ?').bind(g.id, now.day).first()
  if (existing) return c.json({ error: 'already done today' }, 409)

  let proofKey: string | null = null
  let proofType: string | null = null
  const ct = c.req.header('content-type') ?? ''
  if (ct.startsWith('multipart/form-data')) {
    const form = await c.req.formData()
    const file = form.get('proof') as unknown as File | null
    if (file && typeof file === 'object' && file.size > 0) {
      if (file.size > MAX_PROOF) return c.json({ error: 'proof is too big (25MB max)' }, 413)
      const type = file.type || 'application/octet-stream'
      if (!type.startsWith('image/') && !type.startsWith('video/')) return c.json({ error: 'proof must be a photo or video' }, 400)
      proofKey = `${u.id}/${crypto.randomUUID()}`
      proofType = type.startsWith('video/') ? 'video' : 'image'
      await c.env.PROOFS.put(proofKey, file.stream(), { httpMetadata: { contentType: type } })
    }
  }
  if (proofRequired(g, now.day) && !proofKey) return c.json({ error: 'proof required', proofRequired: true }, 400)

  const r = applyCheckin(g, now, !!proofKey)
  const before = levelFor(u.xp)
  const after = levelFor(u.xp + r.xp)
  const levelUp = after.level > before.level
  const checkinId = crypto.randomUUID()
  let gems = r.gems + (levelUp ? GEMS.levelUp : 0)
  const writes: D1PreparedStatement[] = []

  // treasure chest every CHEST_EVERY check-ins
  let progress = (u.chest_progress ?? 0) + 1
  let chest: ChestPrize | null = null
  let freezes = 0
  if (progress >= CHEST_EVERY) {
    progress = 0
    chest = rollChest(randomUnit())
    const pay = chestPayout(chest, u.freezes)
    freezes += pay.freezes
    gems += pay.gems
  }

  // team-ups on this goal
  const teamOut: Array<{ partner: string; teamDay: boolean; streak: number; length: number | null; finished: boolean; bonus: number; partnerDone: boolean }> = []
  const notes: Array<Promise<unknown>> = []
  const teammates = new Set<string>() // they get a team message instead of the generic one
  for (const t of (await myTeams(c.env, u.id)).filter((t) => t.status === 'active' && (t.a_goal === g.id || t.b_goal === g.id))) {
    const side = t.a_goal === g.id && t.a_user === u.id ? 'a' : 'b'
    teammates.add(t.partner_id)
    const tc = teamCheckin(t, side, now.day)
    const partnerGoal = await c.env.DB.prepare('SELECT title FROM goals WHERE id = ?')
      .bind(side === 'a' ? t.b_goal : t.a_goal)
      .first<{ title: string }>()
    let bonus = 0
    let status: TeamRow['status'] = 'active'
    let partnerGems = 0
    let partnerChest: ChestPrize | null = null
    if (tc.teamDay) {
      bonus = TEAM_GEMS
      partnerGems = TEAM_GEMS
      if (tc.finished) {
        status = 'done'
        bonus += teamPrize(t.length!)
        partnerGems += teamPrize(t.length!)
        // finishing a challenge also opens a big chest for each of you
        const mine = rollChest(randomUnit(), true)
        const pay = chestPayout(mine, u.freezes + freezes)
        chest = mine
        freezes += pay.freezes
        bonus += pay.gems
        partnerChest = rollChest(randomUnit(), true)
      }
      gems += bonus
    }
    writes.push(c.env.DB.prepare('UPDATE teams SET a_day = ?, b_day = ?, streak = ?, best = ?, last_day = ?, status = ? WHERE id = ?').bind(tc.a_day, tc.b_day, tc.streak, tc.best, tc.last_day, status, t.id))
    if (partnerGems || partnerChest) {
      const p = await c.env.DB.prepare('SELECT freezes FROM users WHERE id = ?').bind(t.partner_id).first<{ freezes: number }>()
      const pay = partnerChest ? chestPayout(partnerChest, p?.freezes ?? 0) : { gems: 0, freezes: 0 }
      writes.push(c.env.DB.prepare('UPDATE users SET gems = gems + ?, freezes = freezes + ? WHERE id = ?').bind(partnerGems + pay.gems, pay.freezes, t.partner_id))
    }
    teamOut.push({ partner: t.partner_name, teamDay: tc.teamDay, streak: tc.streak, length: t.length, finished: tc.finished, bonus, partnerDone: tc.teamDay })

    const what = partnerGoal?.title ?? g.title
    const note = tc.finished ? { title: `🏆 You and ${u.name} finished the ${t.length}-day challenge!`, body: `+${partnerGems} 💎 and a big treasure chest. Legends.` } : tc.teamDay ? { title: `🤝 Team day with ${u.name}! 🔥${tc.streak}`, body: `You both did it. +${TEAM_GEMS} 💎 each.` } : { title: `${u.name} did theirs ✅`, body: `Your turn: ${what}. Don't let ${u.name} down!` }
    notes.push(pushToUser(c.env, t.partner_id, { ...note, url: '/', tag: `team-${t.id}` }))
    notes.push(emit(c.env, t.partner_id, { type: 'team', scopes: ['today', 'me'], text: `${note.title} ${note.body}`, url: '/' }))
  }

  writes.unshift(c.env.DB.prepare('INSERT INTO checkins (id, goal_id, user_id, day, streak, xp, gems, proof_key, proof_type, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(checkinId, g.id, u.id, now.day, r.streak, r.xp, gems, proofKey, proofType, Date.now()), c.env.DB.prepare('UPDATE goals SET streak = ?, best = ?, last_done = ? WHERE id = ?').bind(r.streak, r.best, r.last_done, g.id), c.env.DB.prepare('UPDATE users SET xp = xp + ?, gems = gems + ?, freezes = freezes + ?, chest_progress = ? WHERE id = ?').bind(r.xp, gems, freezes, progress, u.id))
  await c.env.DB.batch(writes)
  c.executionCtx.waitUntil(Promise.all(notes))

  const friends = await friendIds(c.env, u.id)
  if (r.milestone) {
    c.executionCtx.waitUntil(Promise.all(friends.map((fid) => pushToUser(c.env, fid, { title: `${u.name} hit a ${r.milestone}-day streak 🔥`, body: `"${g.title}". Send them a cheer!`, url: '/friends', tag: `ms-${checkinId}` }))))
  }
  const brag = r.milestone ? `${u.name} hit a ${r.milestone}-day streak on "${g.title}" 🏆` : `${u.name} did "${g.title}"${r.counts ? ` 🔥${r.streak}` : ''}`
  c.executionCtx.waitUntil(
    emit(
      c.env,
      friends.filter((f) => !teammates.has(f)),
      { type: 'checkin', scopes: ['friends', 'feed'], text: brag, url: '/friends' }
    )
  )

  return c.json({ ...r, gems, checkinId, levelUp, chest, teams: teamOut, user: publicUser({ ...u, xp: u.xp + r.xp, gems: u.gems + gems, freezes: u.freezes + freezes, chest_progress: progress }) })
})

// ---- team-ups ----

app.post('/api/teams', async (c) => {
  const u = c.get('user')
  const body = await c.req.json().catch(() => ({}))
  const theirs = await c.env.DB.prepare('SELECT * FROM goals WHERE id = ? AND archived = 0').bind(clean(body.goal, 64)).first<GoalRow>()
  if (!theirs || theirs.user_id === u.id) return c.json({ error: 'not found' }, 404)
  const isFriend = await c.env.DB.prepare('SELECT 1 FROM friends WHERE user_id = ? AND friend_id = ?').bind(u.id, theirs.user_id).first()
  if (!isFriend) return c.json({ error: 'You can only team up with buddies' }, 403)
  const existing = (await myTeams(c.env, u.id)).find((t) => t.a_goal === theirs.id || t.b_goal === theirs.id)
  if (existing) return c.json({ error: "You're already teamed up on that one" }, 409)
  const length = TEAM_LENGTHS.includes(body.length) ? body.length : null

  let mine: GoalRow | null = null
  if (body.mine) {
    mine = await c.env.DB.prepare('SELECT * FROM goals WHERE id = ? AND user_id = ? AND archived = 0').bind(clean(body.mine, 64), u.id).first<GoalRow>()
    if (!mine) return c.json({ error: 'not found' }, 404)
  } else {
    // your own copy of their goal
    const id = crypto.randomUUID()
    await c.env.DB.prepare('INSERT INTO goals (id, user_id, title, activity, days, deadline, proof, steps, remind, remind_lead, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, u.id, theirs.title, theirs.activity, theirs.days, theirs.deadline, 'never', theirs.steps, theirs.remind ?? 'nag', theirs.remind_lead ?? DEFAULT_LEAD, Date.now())
      .run()
    mine = { ...theirs, id, user_id: u.id }
  }
  const id = crypto.randomUUID()
  await c.env.DB.prepare('INSERT INTO teams (id, a_user, a_goal, b_user, b_goal, status, length, days, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, u.id, mine.id, theirs.user_id, theirs.id, 'pending', length, mine.days & theirs.days || theirs.days, Date.now())
    .run()
  const what = length ? `a ${length}-day challenge` : 'a team streak'
  c.executionCtx.waitUntil(pushToUser(c.env, theirs.user_id, { title: `${u.name} wants to team up 🤝`, body: `${what} on "${theirs.title}". Tap to say yes!`, url: '/', tag: `invite-${id}` }))
  c.executionCtx.waitUntil(emit(c.env, theirs.user_id, { type: 'team', scopes: ['today'], text: `${u.name} wants to team up on "${theirs.title}" 🤝`, url: '/' }))
  return c.json({ id, goal: mine.id })
})

app.post('/api/teams/:id/accept', async (c) => {
  const u = c.get('user')
  const t = await c.env.DB.prepare("SELECT * FROM teams WHERE id = ? AND b_user = ? AND status = 'pending'").bind(c.req.param('id'), u.id).first<TeamRow>()
  if (!t) return c.json({ error: 'not found' }, 404)
  const now = localNow(new Date(), u.tz)
  const { results: gs } = await c.env.DB.prepare('SELECT id, days, last_done FROM goals WHERE id IN (?, ?)').bind(t.a_goal, t.b_goal).all<{ id: string; days: number; last_done: string | null }>()
  const a = gs.find((g) => g.id === t.a_goal)
  const b = gs.find((g) => g.id === t.b_goal)
  if (!a || !b) return c.json({ error: 'That goal is gone' }, 410)
  const days = a.days & b.days || b.days
  const both = a.last_done === now.day && b.last_done === now.day && isScheduled(now.day, days)
  await c.env.DB.prepare("UPDATE teams SET status = 'active', days = ?, a_day = ?, b_day = ?, start_day = ?, streak = ?, best = ?, last_day = ? WHERE id = ?")
    .bind(days, a.last_done, b.last_done, now.day, both ? 1 : 0, both ? 1 : 0, both ? now.day : null, t.id)
    .run()
  c.executionCtx.waitUntil(pushToUser(c.env, t.a_user, { title: `${u.name} said yes! 🤝`, body: t.length ? `Your ${t.length}-day challenge starts today.` : 'Your team streak starts today.', url: '/', tag: `team-${t.id}` }))
  c.executionCtx.waitUntil(emit(c.env, t.a_user, { type: 'team', scopes: ['today', 'friends'], text: `${u.name} said yes! Team-up starts today 🤝`, url: '/' }))
  return c.json({ ok: true })
})

app.post('/api/teams/:id/decline', async (c) => {
  const u = c.get('user')
  const t = await c.env.DB.prepare("SELECT * FROM teams WHERE id = ? AND b_user = ? AND status = 'pending'").bind(c.req.param('id'), u.id).first<TeamRow>()
  if (!t) return c.json({ error: 'not found' }, 404)
  await c.env.DB.prepare("UPDATE teams SET status = 'declined' WHERE id = ?").bind(t.id).run()
  c.executionCtx.waitUntil(emit(c.env, t.a_user, { type: 'sync', scopes: ['today', 'friends'] }))
  return c.json({ ok: true })
})

app.delete('/api/teams/:id', async (c) => {
  const u = c.get('user')
  const t = (await myTeams(c.env, u.id)).find((t) => t.id === c.req.param('id'))
  if (!t) return c.json({ error: 'not found' }, 404)
  await c.env.DB.prepare("UPDATE teams SET status = 'ended' WHERE id = ?").bind(t.id).run()
  c.executionCtx.waitUntil(emit(c.env, t.partner_id, { type: 'sync', scopes: ['today', 'friends'], text: t.status === 'active' ? `${u.name} left your team-up 💔` : undefined, url: '/' }))
  return c.json({ ok: true })
})

// ---- shop ----

app.post('/api/shop/freeze', async (c) => {
  const u = c.get('user')
  if (u.freezes >= MAX_FREEZES) return c.json({ error: `You can only hold ${MAX_FREEZES} freezes at a time` }, 400)
  const r = await c.env.DB.prepare('UPDATE users SET gems = gems - ?, freezes = freezes + 1 WHERE id = ? AND gems >= ? AND freezes < ?').bind(FREEZE_PRICE, u.id, FREEZE_PRICE, MAX_FREEZES).run()
  if (!r.meta.changes) return c.json({ error: 'Not enough gems 💎' }, 400)
  return c.json({ user: publicUser({ ...u, gems: u.gems - FREEZE_PRICE, freezes: u.freezes + 1 }) })
})

app.post('/api/goals/:id/repair', async (c) => {
  const u = c.get('user')
  const g = await c.env.DB.prepare('SELECT * FROM goals WHERE id = ? AND user_id = ? AND archived = 0').bind(c.req.param('id'), u.id).first<GoalRow>()
  if (!g) return c.json({ error: 'not found' }, 404)
  const now = localNow(new Date(), u.tz)
  if (!canRepair(g, now)) return c.json({ error: 'This streak can no longer be repaired' }, 400)
  const paid = await c.env.DB.prepare('UPDATE users SET gems = gems - ? WHERE id = ? AND gems >= ?').bind(REPAIR_PRICE, u.id, REPAIR_PRICE).run()
  if (!paid.meta.changes) return c.json({ error: 'Not enough gems 💎' }, 400)
  const fixed = repair(g, now)
  await c.env.DB.prepare('UPDATE goals SET streak = ?, best = ?, last_done = ?, frozen_day = ?, lost_streak = 0, missed_day = NULL WHERE id = ?').bind(fixed.streak, fixed.best, fixed.last_done, fixed.frozen_day, g.id).run()
  return c.json({ streak: fixed.streak, user: publicUser({ ...u, gems: u.gems - REPAIR_PRICE }) })
})

// ---- custom activities ----

app.get('/api/activities', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT id, name, emoji, anim, color FROM activities WHERE user_id = ? ORDER BY created_at').bind(c.get('user').id).all()
  return c.json({ activities: results })
})

app.post('/api/activities', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const name = clean(body.name, 40)
  const emoji = clean(body.emoji, 16)
  if (!name || !emoji) return c.json({ error: 'name and emoji required' }, 400)
  const anim = ANIMS.includes(body.anim) ? body.anim : 'bounce'
  const color = clean(body.color, 9) || '#FFE8C2'
  const id = 'c-' + crypto.randomUUID()
  await c.env.DB.prepare('INSERT INTO activities (id, user_id, name, emoji, anim, color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, c.get('user').id, name, emoji, anim, color, Date.now()).run()
  return c.json({ activity: { id, name, emoji, anim, color } })
})

app.delete('/api/activities/:id', async (c) => {
  await c.env.DB.prepare('DELETE FROM activities WHERE id = ? AND user_id = ?').bind(c.req.param('id'), c.get('user').id).run()
  return c.json({ ok: true })
})

// ---- friends ----

async function friendIds(env: Env, userId: string): Promise<string[]> {
  const { results } = await env.DB.prepare('SELECT friend_id FROM friends WHERE user_id = ?').bind(userId).all<{ friend_id: string }>()
  return results.map((r) => r.friend_id)
}

app.get('/api/friends', async (c) => {
  const u = c.get('user')
  const { results: users } = await c.env.DB.prepare('SELECT u.id, u.name, u.color, u.tz, u.friend_code, u.xp, u.gems, u.freezes FROM friends f JOIN users u ON u.id = f.friend_id WHERE f.user_id = ? ORDER BY u.name').bind(u.id).all<User>()
  if (!users.length) return c.json({ friends: [] })
  const ids = users.map((f) => f.id)
  const { results: goals } = await c.env.DB.prepare(`SELECT * FROM goals WHERE archived = 0 AND user_id IN (${ids.map(() => '?').join(',')}) ORDER BY created_at`)
    .bind(...ids)
    .all<GoalRow>()
  const custom = await customActivities(c.env, ids)
  const teamed = new Set((await myTeams(c.env, u.id)).flatMap((t) => [t.a_goal, t.b_goal]))
  const friends = users.map((f) => {
    const now = localNow(new Date(), f.tz)
    return {
      id: f.id,
      name: f.name,
      color: f.color,
      level: levelFor(f.xp).level,
      goals: goals
        .filter((g) => g.user_id === f.id)
        .map((g) => {
          const v = goalView(g, now)
          return { id: v.id, title: v.title, activity: v.activity, teamed: teamed.has(v.id), streak: v.streak, best: v.best, doneToday: v.doneToday, scheduledToday: v.scheduledToday, minsLeft: v.minsLeft }
        })
    }
  })
  return c.json({ friends, activities: custom })
})

async function customActivities(env: Env, userIds: string[]) {
  if (!userIds.length) return []
  const { results } = await env.DB.prepare(`SELECT id, name, emoji, anim, color FROM activities WHERE user_id IN (${userIds.map(() => '?').join(',')})`)
    .bind(...userIds)
    .all()
  return results
}

app.post('/api/friends', async (c) => {
  const u = c.get('user')
  const body = await c.req.json().catch(() => ({}))
  const code = clean(body.code, 12).toUpperCase()
  const f = await c.env.DB.prepare('SELECT id, name, color, tz, friend_code, xp, gems, freezes FROM users WHERE friend_code = ?').bind(code).first<User>()
  if (!f) return c.json({ error: "Hmm, I couldn't find anyone with that code" }, 404)
  if (f.id === u.id) return c.json({ error: "That's your own code, silly 🐤" }, 400)
  const now = Date.now()
  await c.env.DB.batch([c.env.DB.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id, created_at) VALUES (?, ?, ?)').bind(u.id, f.id, now), c.env.DB.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id, created_at) VALUES (?, ?, ?)').bind(f.id, u.id, now)])
  c.executionCtx.waitUntil(pushToUser(c.env, f.id, { title: `${u.name} is now your buddy 🤝`, body: "You can see each other's streaks now. No slacking!", url: '/friends', tag: `friend-${u.id}` }))
  c.executionCtx.waitUntil(emit(c.env, f.id, { type: 'friend', scopes: ['friends', 'feed'], text: `${u.name} is now your buddy 🤝`, url: '/friends' }))
  return c.json({ friend: { id: f.id, name: f.name } })
})

app.delete('/api/friends/:id', async (c) => {
  const u = c.get('user')
  const fid = c.req.param('id')
  await c.env.DB.batch([c.env.DB.prepare('DELETE FROM friends WHERE user_id = ? AND friend_id = ?').bind(u.id, fid), c.env.DB.prepare('DELETE FROM friends WHERE user_id = ? AND friend_id = ?').bind(fid, u.id)])
  c.executionCtx.waitUntil(emit(c.env, fid, { type: 'sync', scopes: ['friends', 'feed'] }))
  return c.json({ ok: true })
})

app.post('/api/friends/:id/nudge', async (c) => {
  const u = c.get('user')
  const fid = c.req.param('id')
  const isFriend = await c.env.DB.prepare('SELECT 1 FROM friends WHERE user_id = ? AND friend_id = ?').bind(u.id, fid).first()
  if (!isFriend) return c.json({ error: 'not friends' }, 404)
  const last = await c.env.DB.prepare('SELECT at FROM nudges WHERE from_id = ? AND to_id = ?').bind(u.id, fid).first<{ at: number }>()
  if (last && Date.now() - last.at < 30 * 60 * 1000) return c.json({ error: 'You already poked them recently. Give them a minute!' }, 429)
  const f = await c.env.DB.prepare('SELECT tz FROM users WHERE id = ?').bind(fid).first<{ tz: string }>()
  const now = localNow(new Date(), f?.tz ?? 'UTC')
  const pending = (await loadGoals(c.env, fid)).find((g) => isScheduled(now.day, g.days) && g.last_done !== now.day)
  await c.env.DB.prepare('INSERT INTO nudges (from_id, to_id, at) VALUES (?, ?, ?) ON CONFLICT(from_id, to_id) DO UPDATE SET at = excluded.at').bind(u.id, fid, Date.now()).run()
  const sent = await pushToUser(c.env, fid, { title: `👉 ${u.name} poked you!`, body: pending ? `Go ${pending.title}! ${u.name} is counting on you.` : `${u.name} says hi and wants you to keep it up!`, url: '/', tag: `nudge-${u.id}` })
  c.executionCtx.waitUntil(emit(c.env, fid, { type: 'poke', scopes: [], text: pending ? `👉 ${u.name} poked you! Go ${pending.title}!` : `👉 ${u.name} poked you!`, url: '/' }))
  return c.json({ ok: true, sent })
})

// ---- feed + cheers ----

app.get('/api/feed', async (c) => {
  const u = c.get('user')
  const ids = [u.id, ...(await friendIds(c.env, u.id))]
  const { results } = await c.env.DB.prepare(
    `SELECT k.id, k.day, k.streak, k.proof_key, k.proof_type, k.created_at, g.title, g.activity, us.id AS user_id, us.name, us.color,
       (SELECT COUNT(*) FROM cheers ch WHERE ch.checkin_id = k.id) AS cheers,
       (SELECT COUNT(*) FROM cheers ch WHERE ch.checkin_id = k.id AND ch.user_id = ?) AS cheered
     FROM checkins k JOIN goals g ON g.id = k.goal_id JOIN users us ON us.id = k.user_id
     WHERE k.user_id IN (${ids.map(() => '?').join(',')})
     ORDER BY k.created_at DESC LIMIT 50`
  )
    .bind(u.id, ...ids)
    .all<any>()
  const custom = await customActivities(c.env, ids)
  return c.json({
    activities: custom,
    items: results.map((r) => ({
      id: r.id,
      day: r.day,
      streak: r.streak,
      title: r.title,
      activity: r.activity,
      at: r.created_at,
      user: { id: r.user_id, name: r.name, color: r.color, me: r.user_id === u.id },
      proof: r.proof_key ? { url: `/proof/${r.proof_key}`, type: r.proof_type } : null,
      cheers: r.cheers,
      cheered: !!r.cheered
    }))
  })
})

app.post('/api/cheers/:checkinId', async (c) => {
  const u = c.get('user')
  const k = await c.env.DB.prepare('SELECT k.id, k.user_id, g.title FROM checkins k JOIN goals g ON g.id = k.goal_id WHERE k.id = ?').bind(c.req.param('checkinId')).first<{ id: string; user_id: string; title: string }>()
  if (!k) return c.json({ error: 'not found' }, 404)
  if (k.user_id !== u.id) {
    const ok = await c.env.DB.prepare('SELECT 1 FROM friends WHERE user_id = ? AND friend_id = ?').bind(u.id, k.user_id).first()
    if (!ok) return c.json({ error: 'not found' }, 404)
  }
  const r = await c.env.DB.prepare('INSERT OR IGNORE INTO cheers (checkin_id, user_id, at) VALUES (?, ?, ?)').bind(k.id, u.id, Date.now()).run()
  if (r.meta.changes && k.user_id !== u.id) {
    c.executionCtx.waitUntil(pushToUser(c.env, k.user_id, { title: `${u.name} cheered you on 🎉`, body: `for "${k.title}". Keep going!`, url: '/friends', tag: `cheer-${k.id}` }))
    c.executionCtx.waitUntil(emit(c.env, k.user_id, { type: 'cheer', scopes: ['feed'], text: `${u.name} cheered "${k.title}" 🎉`, url: '/friends' }))
  }
  return c.json({ ok: true })
})

app.all('/api/*', (c) => c.json({ error: 'not found' }, 404))

// proof media: keys are long random ids, so the URL itself is the capability
app.get('/proof/:uid/:key', async (c) => {
  const obj = await c.env.PROOFS.get(`${c.req.param('uid')}/${c.req.param('key')}`)
  if (!obj) return c.notFound()
  const headers = new Headers()
  obj.writeHttpMetadata(headers)
  headers.set('cache-control', 'private, max-age=31536000, immutable')
  return new Response(obj.body, { headers })
})

app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw))

// ---- the nagging engine: runs every 5 minutes ----

export async function nagAll(env: Env, date = new Date()): Promise<{ nags: number; lost: number }> {
  const { results } = await env.DB.prepare('SELECT g.*, u.tz, u.freezes FROM goals g JOIN users u ON u.id = g.user_id WHERE g.archived = 0').all<GoalRow & { tz: string; freezes: number }>()
  const freezes = new Map<string, number>()
  const friendNames = new Map<string, string[]>()
  async function friendsOf(userId: string): Promise<string[]> {
    if (!friendNames.has(userId)) {
      const { results: fr } = await env.DB.prepare('SELECT u.name FROM friends f JOIN users u ON u.id = f.friend_id WHERE f.user_id = ?').bind(userId).all<{ name: string }>()
      friendNames.set(
        userId,
        fr.map((f) => f.name)
      )
    }
    return friendNames.get(userId)!
  }

  // active team-ups: who's the partner on each goal, and have they done theirs today?
  const { results: teams } = await env.DB.prepare(
    `SELECT t.*, ua.tz AS a_tz, ua.name AS a_name, ub.tz AS b_tz, ub.name AS b_name FROM teams t
     JOIN users ua ON ua.id = t.a_user JOIN users ub ON ub.id = t.b_user WHERE t.status = 'active'`
  ).all<TeamRow & { a_tz: string; a_name: string; b_tz: string; b_name: string }>()
  const partnerOf = new Map<string, { name: string; day: string | null; streak: number }>()
  let lost = 0
  for (const t of teams) {
    const today = localNow(date, t.a_tz).day
    if (teamBroken(t, today)) {
      const failed = !!t.length
      await env.DB.prepare(failed ? "UPDATE teams SET status = 'failed' WHERE id = ?" : 'UPDATE teams SET streak = 0, last_day = NULL, start_day = ? WHERE id = ?')
        .bind(...(failed ? [t.id] : [today, t.id]))
        .run()
      for (const [uid, other] of [
        [t.a_user, t.b_name],
        [t.b_user, t.a_name]
      ]) {
        const note = failed ? { title: '💔 Challenge failed', body: `You and ${other} missed a day. Team up again from Buddies!` } : { title: `💔 Team streak with ${other} broke`, body: 'Start a new one today!' }
        await pushToUser(env, uid, { ...note, url: '/', tag: `team-${t.id}` })
        await emit(env, uid, { type: 'streak', scopes: ['today'], text: `${note.title}. ${note.body}`, url: '/' })
      }
      lost++
      if (failed) continue
      t.streak = 0
    }
    partnerOf.set(t.a_goal, { name: t.b_name, day: t.b_day, streak: t.streak })
    partnerOf.set(t.b_goal, { name: t.a_name, day: t.a_day, streak: t.streak })
  }

  let nags = 0
  for (const g of results) {
    const now = localNow(date, g.tz)
    if (g.streak > 0 && effectiveStreak(g, now) === 0 && g.lost_day !== now.day) {
      if (!freezes.has(g.user_id)) freezes.set(g.user_id, g.freezes)
      const left = freezes.get(g.user_id)!
      const out = resolveLoss(g, now, left)
      if (out.kind === 'freeze') {
        freezes.set(g.user_id, left - 1)
        await env.DB.batch([env.DB.prepare('UPDATE goals SET last_done = ?, frozen_day = ? WHERE id = ?').bind(out.day, out.day, g.id), env.DB.prepare('UPDATE users SET freezes = MAX(0, freezes - 1) WHERE id = ?').bind(g.user_id)])
        const fm = freezeMessage(g.title, g.streak, left - 1)
        await pushToUser(env, g.user_id, { ...fm, url: '/', tag: `freeze-${g.id}` })
        await emit(env, g.user_id, { type: 'streak', scopes: ['today', 'me'], text: `${fm.title} ${fm.body}`, url: '/' })
      } else {
        await env.DB.prepare('UPDATE goals SET streak = 0, lost_day = ?, lost_streak = ?, missed_day = ? WHERE id = ?')
          .bind(now.day, out.missed ? g.streak : 0, out.missed, g.id)
          .run()
        const lm = lostMessage(g.title, g.streak, !!out.missed)
        await pushToUser(env, g.user_id, { ...lm, url: '/', tag: `lost-${g.id}` })
        await emit(env, g.user_id, { type: 'streak', scopes: ['today', 'me'], text: `${lm.title} ${lm.body}`, url: '/' })
        lost++
      }
      continue
    }
    const due = nagDue(g, now)
    if (!due) continue
    await env.DB.prepare('UPDATE goals SET nag_day = ?, nag_slot = ? WHERE id = ?').bind(now.day, due.slot, g.id).run()
    const names = await friendsOf(g.user_id)
    const seed = Math.floor(date.getTime() / 60000)
    const friend = names.length ? names[seed % names.length] : null
    const team = partnerOf.get(g.id)
    const msg = team ? teamNag(g.title, due, team.name, team.day === now.day, team.streak, seed) : nagMessage(g.title, due, effectiveStreak(g, now), friend, seed)
    const left = stepsLeft(g, now.day)
    if (left.length) msg.body += ` Still left: ${left.join(', ')}.`
    await pushToUser(env, g.user_id, { ...msg, url: `/?goal=${g.id}`, tag: `nag-${g.id}`, nag: true })
    await emit(env, g.user_id, { type: 'nag', scopes: ['today'], text: `${msg.title} ${msg.body}`, url: '/' })
    nags++
  }
  return { nags, lost }
}

export { Inbox } from './live'

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(nagAll(env).then((r) => console.log('nag run', r)))
  }
} satisfies ExportedHandler<Env>
