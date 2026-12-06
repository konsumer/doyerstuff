import { router, useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { AppState, Linking, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Bird, { type Mood } from '../../components/Bird'
import Celebration, { type CelebrationData } from '../../components/Celebration'
import Character from '../../components/Character'
import { Bar, Bubble, Button, Card, Flame, Gems, T } from '../../components/ui'
import { findActivity } from '../../lib/activities'
import { api, ApiError, type CheckinResult, type Goal, type Invite, type Team, type User } from '../../lib/api'
import { useLive } from '../../lib/live'
import { scheduleNags } from '../../lib/localNags'
import { useAppUpdates } from '../../lib/updates'
import { pickProof, proofForm } from '../../lib/proof'
import { enablePush, pushState, type PushState } from '../../lib/push'
import { playTap } from '../../lib/sound'
import { useSession } from '../../lib/session'
import { C, tile, wash } from '../../lib/theme'
import { fmtDays, fmtLeft, fmtTime, urgency } from '../../lib/time'

const MOOD: Record<string, Mood> = { none: 'happy', calm: 'normal', soon: 'worried', close: 'angry', panic: 'panic' }

// one-shot reminder goals stay calm until their reminder time, instead of panicking all afternoon
function goalUrgency(g: Goal, mins: number | null) {
  if (g.remind === 'once') return mins === null ? 'none' : mins <= g.remindLead ? 'soon' : 'calm'
  return urgency(mins)
}

function reminderAt(g: Goal) {
  return ((g.deadline ?? 21 * 60 + 30) + 1440 - g.remindLead) % 1440
}

function doyLine(goals: Goal[], left: (g: Goal) => number | null, name: string): { mood: Mood; text: string } {
  if (!goals.length) return { mood: 'happy', text: `Hi ${name}! What do you want to get better at? Make a goal and I'll keep you honest.` }
  const lost = goals.find((g) => g.lostStreak > 0)
  if (lost) return { mood: 'sad', text: `Your ${lost.lostStreak}-day streak for "${lost.title}" broke 😭 You can still repair it!` }
  const pending = goals.filter((g) => g.scheduledToday && !g.doneToday && !g.frozenToday).sort((a, b) => (left(a) ?? 0) - (left(b) ?? 0))
  if (!pending.length) {
    if (goals.some((g) => g.doneToday)) return { mood: 'happy', text: 'Everything is done today! 🎉 I am so proud of you. See you tomorrow!' }
    return { mood: 'happy', text: 'Day off today! Rest up, champ.' }
  }
  const g = pending[0]
  const m = left(g) ?? 0
  const u = goalUrgency(g, m)
  const waiting = pending.find((p) => p.team?.status === 'active' && p.team.partnerDone)
  if (waiting && (u === 'calm' || u === 'none' || waiting === g)) return { mood: 'worried', text: `${waiting.team!.partner.name} already did theirs! Don't leave them hanging: ${waiting.title} 🤝` }
  const lines: Record<string, string> = {
    calm: `Ready when you are! Time to ${g.title}?`,
    soon: `Ahem. You still need to ${g.title}. ${fmtLeft(m)}.`,
    close: `Seriously, ${name}. ${g.title.toUpperCase()}. ${fmtLeft(m)}!`,
    panic: g.streak > 0 ? `AAAA! Your ${g.streak}-day streak dies in ${m} minutes!!! 😱` : `${m} MINUTES! ${g.title.toUpperCase()}! GO GO GO!`
  }
  return { mood: MOOD[u], text: lines[u] ?? '' }
}

export default function Today() {
  const insets = useSafeAreaInsets()
  const { user, setUser, config, custom } = useSession()
  const [goals, setGoals] = useState<Goal[] | null>(null)
  const [invites, setInvites] = useState<Invite[]>([])
  const updates = useAppUpdates()
  const [fetchedAt, setFetchedAt] = useState(Date.now())
  const [, tick] = useState(0)
  const [busy, setBusy] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [party, setParty] = useState<CelebrationData | null>(null)
  const [push, setPush] = useState<PushState>('on')
  const [err, setErr] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const r = await api<{ user: User; goals: Goal[]; invites: Invite[] }>('/today')
      setGoals(r.goals)
      setInvites(r.invites ?? [])
      scheduleNags(r.goals)
      setUser(r.user)
      setFetchedAt(Date.now())
      setErr(null)
    } catch (e: any) {
      setErr(e.message)
    }
  }, [setUser])

  useLive(['today'], load)

  // coming back to the app: refresh (and re-plan on-device reminders)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && load())
    return () => sub.remove()
  }, [load])

  useFocusEffect(
    useCallback(() => {
      load()
      pushState(config?.vapidPublicKey)
        .then(setPush)
        .catch(() => setPush('unsupported'))
    }, [load, config?.vapidPublicKey])
  )

  useEffect(() => {
    const a = setInterval(() => tick((x) => x + 1), 30_000)
    const b = setInterval(load, 5 * 60_000)
    return () => {
      clearInterval(a)
      clearInterval(b)
    }
  }, [load])

  const left = (g: Goal) => (g.minsLeft === null ? null : Math.max(0, g.minsLeft - Math.floor((Date.now() - fetchedAt) / 60000)))

  async function checkin(g: Goal, withProof: boolean) {
    setErr(null)
    let form: FormData | undefined
    if (withProof) {
      const p = await pickProof()
      if (!p) return
      form = proofForm(p)
    }
    setBusy(g.id)
    try {
      const r = await api<CheckinResult>(`/goals/${g.id}/checkin`, { method: 'POST', form })
      setUser(r.user)
      setParty({ result: r, activity: findActivity(g.activity, custom), title: g.title, prevStreak: g.streak })
      load()
    } catch (e) {
      if (e instanceof ApiError && e.data?.proofRequired) setErr('Doy needs proof today 📸')
      else setErr((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  async function repairStreak(g: Goal) {
    setBusy(g.id)
    try {
      const r = await api<{ user: User }>(`/goals/${g.id}/repair`, { method: 'POST' })
      setUser(r.user)
      load()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  async function turnOnPush() {
    try {
      setPush(await enablePush(config?.vapidPublicKey ?? null))
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  if (!user) return null
  const list = goals ?? []
  const sorted = [...list].sort((a, b) => rank(a) - rank(b) || (left(a) ?? 9999) - (left(b) ?? 9999))
  const doy = doyLine(list, left, user.name)
  const topStreak = list.reduce((m, g) => Math.max(m, g.streak), 0)
  const doneCount = list.filter((g) => g.scheduledToday && g.doneToday).length
  const dueCount = list.filter((g) => g.scheduledToday).length

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {/* top bar */}
      <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 18, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 2, borderBottomColor: C.line, backgroundColor: C.bg }}>
        <Pressable onPress={() => router.push('/me')} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ backgroundColor: C.purple, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 }}>
            <T weight='black' size={14} color={C.onAccent}>
              LV {user.level.level}
            </T>
          </View>
          <View style={{ width: 70 }}>
            <Bar value={user.level.into / user.level.need} height={10} />
          </View>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <Flame n={topStreak} dim={topStreak === 0} />
          <Pressable onPress={() => router.push('/shop')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Gems n={user.gems} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
              <Text style={{ fontSize: 18 }}>🧊</Text>
              <T weight='black' size={18} color={C.blue}>
                {user.freezes}
              </T>
            </View>
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 60, gap: 14, maxWidth: 640, width: '100%', alignSelf: 'center' }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => (setRefreshing(true), await load(), setRefreshing(false))} />}>
        {/* Doy */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Bird size={96} mood={doy.mood} />
          <Bubble style={{ flex: 1 }}>
            <T weight='bold' size={16}>
              {doy.text}
            </T>
          </Bubble>
        </View>

        {dueCount > 0 ? (
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T weight='black' size={14} color={C.muted}>
                TODAY
              </T>
              <T weight='black' size={14} color={doneCount === dueCount ? C.green : C.muted}>
                {doneCount}/{dueCount} DONE
              </T>
            </View>
            <Bar value={doneCount / dueCount} color={C.green} height={16} />
          </View>
        ) : null}

        {updates.apk ? <UpdateBanner icon='📦' text={`A new version of Doyer is out (${updates.apk.name}). Tap to download, then open it to install.`} action='Get it' onPress={() => Linking.openURL(updates.apk!.url)} /> : updates.restartReady ? <UpdateBanner icon='✨' text='Doyer got an update!' action='Restart' onPress={updates.restart} /> : null}

        {list.length > 0 ? <ChestProgress n={user.chestProgress} every={user.chestEvery} /> : null}

        {invites.map((t) => (
          <InviteCard key={t.id} invite={t} onDone={load} />
        ))}

        {push !== 'on' && list.length > 0 ? <PushBanner state={push} onEnable={turnOnPush} /> : null}

        {err ? (
          <Card style={{ borderColor: C.red, backgroundColor: wash(C.red, 0.1) }}>
            <T weight='bold' color={C.redDark}>
              {err}
            </T>
          </Card>
        ) : null}

        {sorted.map((g) => (
          <GoalCard key={g.id} goal={g} minsLeft={left(g)} busy={busy === g.id} onDone={(p) => checkin(g, p)} onRepair={() => repairStreak(g)} canAffordRepair={user.gems >= (config?.prices.repair ?? 100)} repairPrice={config?.prices.repair ?? 100} />
        ))}

        {goals && list.length === 0 ? <Button title='Make my first goal' icon='✨' color='green' onPress={() => router.push('/goal/new')} /> : <Button title='New goal' icon='➕' color='white' onPress={() => router.push('/goal/new')} />}
      </ScrollView>

      <Celebration data={party} onClose={() => setParty(null)} />
    </View>
  )
}

function rank(g: Goal) {
  if (g.lostStreak > 0) return 0
  if (g.scheduledToday && !g.doneToday && !g.frozenToday) return 1
  if (g.doneToday || g.frozenToday) return 2
  return 3
}

function PushBanner({ state, onEnable }: { state: PushState; onEnable: () => void }) {
  if (state === 'unsupported') return null
  const text = state === 'install' ? 'To get reminders on iPhone, tap Share → "Add to Home Screen", then open Doyer from there.' : state === 'blocked' ? 'Notifications are blocked. Turn them on in your browser settings so I can bug you!' : "Turn on reminders so I can bug you! That's kind of my whole thing."
  return (
    <Card style={{ borderColor: C.blue, backgroundColor: wash(C.blue, 0.1), flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Text style={{ fontSize: 34 }}>🔔</Text>
      <View style={{ flex: 1, gap: 8 }}>
        <T weight='bold' size={15}>
          {text}
        </T>
        {state === 'off' ? <Button title='Turn on' small color='blue' onPress={onEnable} /> : null}
      </View>
    </Card>
  )
}

function GoalCard({ goal: g, minsLeft, busy, onDone, onRepair, canAffordRepair, repairPrice }: { goal: Goal; minsLeft: number | null; busy: boolean; onDone: (proof: boolean) => void; onRepair: () => void; canAffordRepair: boolean; repairPrice: number }) {
  const { custom } = useSession()
  const act = findActivity(g.activity, custom)
  const pending = g.scheduledToday && !g.doneToday && !g.frozenToday
  const u = pending ? goalUrgency(g, minsLeft) : 'none'
  const mood: Mood = g.doneToday ? 'happy' : g.lostStreak > 0 ? 'sad' : pending ? MOOD[u] : 'normal'
  const chipColor = { none: C.muted, calm: C.green, soon: C.orange, close: C.red, panic: C.red }[u]
  const [checked, setChecked] = useState(g.stepsDone)
  useEffect(() => setChecked(g.stepsDone), [g.stepsDone])
  const all = (1 << g.steps.length) - 1
  const count = g.steps.filter((_, i) => checked & (1 << i)).length

  function toggle(i: number) {
    const next = checked ^ (1 << i)
    setChecked(next)
    if (next & (1 << i)) playTap()
    api(`/goals/${g.id}/steps`, { body: { done: next } }).catch(() => {})
    // last box ticked = the whole goal is done
    if (next === all) setTimeout(() => onDone(g.proofRequired), 250)
  }

  return (
    <Card style={[{ gap: 12 }, g.doneToday && { borderColor: wash(C.green, 0.4), backgroundColor: wash(C.green, 0.08) }, u === 'panic' && { borderColor: C.red }, !g.scheduledToday && !g.doneToday && { opacity: 0.75 }]}>
      <Pressable onPress={() => router.push(`/goal/${g.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ backgroundColor: tile(act.color), borderRadius: 18, padding: 4 }}>
          <Character activity={act} size={84} mood={mood} playing={pending || g.doneToday} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <T weight='black' size={18} numberOfLines={2}>
            {g.title}
          </T>
          <T weight='bold' size={13} color={C.muted}>
            {fmtDays(g.days)}
            {g.deadline !== null ? ` · by ${fmtTime(g.deadline)}` : ''}
          </T>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {pending && minsLeft !== null ? <Tag color={chipColor} label={g.remind === 'once' && minsLeft > g.remindLead ? `🔔 ${fmtTime(reminderAt(g))}` : `⏰ ${fmtLeft(minsLeft)}`} /> : null}
            {pending && g.proofRequired ? <Tag color={C.purple} label='📸 proof today' /> : null}
            {pending && g.steps.length ? <Tag color={C.blue} label={`☑️ ${count}/${g.steps.length}`} /> : null}
            {!g.scheduledToday && !g.doneToday ? <Tag color={C.muted} label='😴 day off' /> : null}
            {g.frozenToday ? <Tag color={C.blue} label='🧊 frozen' /> : null}
          </View>
        </View>
        <View style={{ alignItems: 'center' }}>
          <Flame n={g.streak} size={22} dim={!g.doneToday && !g.frozenToday} />
          {g.best > g.streak ? (
            <T size={11} weight='bold' color={C.muted}>
              best {g.best}
            </T>
          ) : null}
        </View>
      </Pressable>

      {g.team ? <TeamStrip team={g.team} /> : null}

      {g.lostStreak > 0 ? <Button title={canAffordRepair ? `Repair ${g.lostStreak}-day streak · 💎${repairPrice}` : `Repair needs 💎${repairPrice}`} color='blue' small disabled={!canAffordRepair} loading={busy} onPress={onRepair} /> : null}

      {g.doneToday ? (
        <T weight='black' size={16} color={C.greenDark} center>
          ✓ Done today. Nice!
        </T>
      ) : g.frozenToday ? null : (
        <View style={{ gap: 8 }}>
          {g.steps.length ? (
            <View style={{ borderRadius: 14, borderWidth: 2, borderColor: C.line, overflow: 'hidden' }}>
              {g.steps.map((st, i) => {
                const on = (checked & (1 << i)) !== 0
                return (
                  <Pressable key={i} onPress={() => toggle(i)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderTopWidth: i ? 1 : 0, borderTopColor: C.line, backgroundColor: on ? wash(C.green, 0.08) : 'transparent' }}>
                    <View style={{ width: 24, height: 24, borderRadius: 8, borderWidth: 2, borderColor: on ? C.green : C.muted, backgroundColor: on ? C.green : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                      {on ? (
                        <T weight='black' size={14} color={C.onAccent}>
                          ✓
                        </T>
                      ) : null}
                    </View>
                    <T weight='bold' size={15} color={on ? C.muted : C.ink} style={on ? { textDecorationLine: 'line-through' } : undefined}>
                      {st}
                    </T>
                  </Pressable>
                )
              })}
            </View>
          ) : null}
          {g.proofRequired ? <Button title='Prove it!' icon='📸' color='purple' loading={busy} onPress={() => onDone(true)} /> : <Button title={g.scheduledToday ? 'I did it!' : 'Did it anyway'} icon='✅' color={g.scheduledToday ? 'green' : 'white'} loading={busy} onPress={() => onDone(false)} />}
          {!g.proofRequired && g.scheduledToday ? (
            <Pressable onPress={() => onDone(true)}>
              <T weight='bold' size={13} color={C.purple} center>
                📸 add a photo/video for +2 💎
              </T>
            </Pressable>
          ) : null}
        </View>
      )}
    </Card>
  )
}

function Tag({ label, color }: { label: string; color: string }) {
  return (
    <View style={{ borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: color + '1F' }}>
      <T weight='black' size={12} color={color}>
        {label}
      </T>
    </View>
  )
}

// how close you are to the next treasure chest
function ChestProgress({ n, every }: { n: number; every: number }) {
  const left = every - n
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Text style={{ fontSize: 26 }}>🎁</Text>
      <View style={{ flex: 1, gap: 4 }}>
        <T weight='bold' size={13} color={C.muted}>
          {left === 1 ? 'Next check-in opens a treasure chest!' : `${left} more check-ins to a treasure chest`}
        </T>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {Array.from({ length: every }, (_, i) => (
            <View key={i} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: i < n ? C.yellow : C.line }} />
          ))}
        </View>
      </View>
    </View>
  )
}

function InviteCard({ invite: t, onDone }: { invite: Invite; onDone: () => void }) {
  const [busy, setBusy] = useState<string | null>(null)
  async function answer(yes: boolean) {
    setBusy(yes ? 'yes' : 'no')
    try {
      await api(`/teams/${t.id}/${yes ? 'accept' : 'decline'}`, { method: 'POST' })
      if (yes) playTap()
      onDone()
    } finally {
      setBusy(null)
    }
  }
  return (
    <Card style={{ borderColor: C.green, backgroundColor: wash(C.green, 0.1), gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Bird size={52} color={t.partner.color} mood='happy' />
        <View style={{ flex: 1 }}>
          <T weight='black' size={16}>
            {t.partner.name} wants to team up! 🤝
          </T>
          <T weight='bold' size={14} color={C.muted}>
            {t.length ? `${t.length}-day challenge` : 'Team streak'} on "{t.goalTitle}". Do it on the same days for bonus 💎, and keep each other going.
          </T>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Button title='No thanks' color='white' small loading={busy === 'no'} onPress={() => answer(false)} />
        </View>
        <View style={{ flex: 2 }}>
          <Button title="Let's go!" color='green' small loading={busy === 'yes'} onPress={() => answer(true)} />
        </View>
      </View>
    </Card>
  )
}

function TeamStrip({ team: t }: { team: Team }) {
  const [sure, setSure] = useState(false)
  async function leave() {
    if (!sure) return setSure(true)
    await api(`/teams/${t.id}`, { method: 'DELETE' })
  }
  const status = t.status === 'pending' ? `Waiting for ${t.partner.name} to say yes…` : t.partnerDone ? `${t.partner.name} did theirs ✅` : `${t.partner.name} hasn't yet`
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 14, backgroundColor: wash(C.green, 0.1) }}>
      <Bird size={34} color={t.partner.color} mood={t.partnerDone ? 'happy' : 'normal'} />
      <View style={{ flex: 1 }}>
        <T weight='black' size={14}>
          🤝 with {t.partner.name}
          {t.status === 'active' ? ` · 🔥${t.streak}` : ''}
          {t.length && t.status === 'active' ? ` · ${t.streak}/${t.length} days` : ''}
        </T>
        <T weight='bold' size={12} color={t.partnerDone ? C.greenDark : C.muted}>
          {status}
        </T>
        {t.length && t.status === 'active' ? (
          <View style={{ marginTop: 4 }}>
            <Bar value={t.streak / t.length} color={C.green} height={6} />
          </View>
        ) : null}
      </View>
      <Pressable onPress={leave} onHoverOut={() => setSure(false)} hitSlop={8}>
        <T weight='bold' size={12} color={sure ? C.red : C.muted}>
          {sure ? 'Leave? Tap again' : 'Leave'}
        </T>
      </Pressable>
    </View>
  )
}

function UpdateBanner({ icon, text, action, onPress }: { icon: string; text: string; action: string; onPress: () => void }) {
  return (
    <Card style={{ borderColor: C.purple, backgroundColor: wash(C.purple, 0.1), flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Text style={{ fontSize: 30 }}>{icon}</Text>
      <T weight='bold' size={14} style={{ flex: 1 }}>
        {text}
      </T>
      <View>
        <Button title={action} color='purple' small onPress={onPress} />
      </View>
    </Card>
  )
}
