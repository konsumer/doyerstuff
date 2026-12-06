import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Character from '../../components/Character'
import { Button, Card, Chip, Input, styles, T } from '../../components/ui'
import { ACTIVITIES, baseId, findActivity, fromCustom, withIdea, type Activity, type Idea } from '../../lib/activities'
import { api, type Goal } from '../../lib/api'
import { useSession } from '../../lib/session'
import { C, tile, wash } from '../../lib/theme'
import { DAY_LETTERS, fmtTime } from '../../lib/time'

const PRESETS = [
  { label: 'Every day', days: 127 },
  { label: 'Weekdays', days: 0b0111110 },
  { label: 'Weekends', days: 0b1000001 }
]
const QUICK_TIMES = [12 * 60, 18 * 60, 20 * 60, 22 * 60]
const SOFT_DEADLINE = 21 * 60 + 30 // matches the server: goals without a deadline are "due" in the evening
const LEADS = [5, 15, 30, 60]
const REMIND = [
  { id: 'nag', label: '🔔 Keep bugging me', hint: 'Starts hours ahead and gets louder' },
  { id: 'once', label: '⏰ Just once', hint: 'One friendly heads-up' }
] as const
const PROOF = [
  { id: 'never', label: 'Trust me', hint: 'Just tap "I did it"' },
  { id: 'sometimes', label: 'Sometimes', hint: 'Doy asks for a photo now and then' },
  { id: 'always', label: 'Always', hint: 'Photo or video every time' }
] as const

export default function GoalEditor() {
  const { id, activity: preset } = useLocalSearchParams<{ id: string; activity?: string }>()
  const isNew = id === 'new'
  const insets = useSafeAreaInsets()
  const { custom } = useSession()
  const [activity, setActivity] = useState<Activity>(findActivity(preset ?? 'drums', custom))
  const [title, setTitle] = useState(isNew ? activity.title : '')
  const [titleTouched, setTitleTouched] = useState(!isNew)
  const [days, setDays] = useState(127)
  const [deadline, setDeadline] = useState<number | null>(activity.deadline !== undefined ? activity.deadline : 22 * 60)
  const [proof, setProof] = useState<Goal['proof']>('never')
  const [remind, setRemind] = useState<Goal['remind']>(activity.remind ?? 'nag')
  const [lead, setLead] = useState(15)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(!isNew)
  const [steps, setSteps] = useState<string[]>([])
  const [stepsTouched, setStepsTouched] = useState(!isNew)
  const [stepDraft, setStepDraft] = useState('')
  const base = ACTIVITIES.find((a) => a.id === baseId(activity.id)) ?? activity

  useEffect(() => {
    if (isNew) return
    api<{ goals: Goal[] }>('/today').then((r) => {
      const g = r.goals.find((x) => x.id === id)
      if (!g) return
      setActivity(findActivity(g.activity, custom))
      setTitle(g.title)
      setDays(g.days)
      setDeadline(g.deadline)
      setProof(g.proof)
      setRemind(g.remind)
      setLead(g.remindLead)
      setSteps(g.steps ?? [])
    })
  }, [id])

  // when the user makes a new activity from here, select it on the way back
  const customCount = useRef(custom.length)
  useEffect(() => {
    if (custom.length > customCount.current) pick(fromCustom(custom[custom.length - 1]))
    customCount.current = custom.length
  }, [custom.length])

  function pick(a: Activity) {
    setActivity(a)
    if (!titleTouched) setTitle(a.title)
    if (!stepsTouched) setSteps([])
    setRemind(a.remind ?? 'nag')
    if (a.deadline !== undefined) setDeadline(a.deadline)
  }

  // a quick pick fills in the wording, prop, and any sensible schedule / checklist for it
  function applyIdea(idea: Idea) {
    setActivity(withIdea(base, idea))
    setTitle(idea.title)
    setTitleTouched(false)
    if (idea.days !== undefined) setDays(idea.days)
    setRemind(idea.remind ?? base.remind ?? 'nag')
    if (idea.deadline !== undefined) setDeadline(idea.deadline)
    if (idea.steps) {
      setSteps(idea.steps)
      setStepsTouched(false)
    }
  }

  function addStep(text: string) {
    const t = text.trim()
    if (!t || steps.includes(t) || steps.length >= 12) return
    setSteps([...steps, t])
    setStepsTouched(true)
    setStepDraft('')
  }

  function removeStep(i: number) {
    setSteps(steps.filter((_, j) => j !== i))
    setStepsTouched(true)
  }

  async function save() {
    if (!title.trim()) return setErr('Give your goal a name first!')
    setSaving(true)
    setErr(null)
    try {
      const body = { title: title.trim(), activity: activity.id, days, deadline, proof, steps, remind, remindLead: lead }
      if (isNew) await api('/goals', { body })
      else await api(`/goals/${id}`, { method: 'PATCH', body })
      close()
    } catch (e) {
      setErr((e as Error).message)
      setSaving(false)
    }
  }

  async function remove() {
    await api(`/goals/${id}`, { method: 'DELETE' })
    close()
  }

  function close() {
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }

  const all = [...ACTIVITIES, ...custom.map(fromCustom)]
  const tiles = showAll ? all : all.slice(0, 11)

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={close} style={{ padding: 10 }}>
          <T size={22} weight='black' color={C.muted}>
            ✕
          </T>
        </Pressable>
        <T weight='black' size={18}>
          {isNew ? 'New goal' : 'Edit goal'}
        </T>
        <View style={{ width: 42 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, gap: 22, paddingBottom: 140, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        <View style={{ alignItems: 'center' }}>
          <View style={{ backgroundColor: tile(activity.color), borderRadius: 40, padding: 10 }}>
            <Character activity={activity} size={150} mood='happy' />
          </View>
        </View>

        <View>
          <T style={styles.label}>What do you want to do?</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {tiles.map((a) => (
              <Tile key={a.id} a={a} active={a.id === baseId(activity.id)} onPress={() => pick(a)} />
            ))}
            {!showAll ? (
              <Pressable onPress={() => setShowAll(true)} style={tileStyle(false, C.card)}>
                <T size={26}>⋯</T>
                <T weight='bold' size={12} color={C.muted}>
                  More
                </T>
              </Pressable>
            ) : (
              <Pressable onPress={() => router.push('/activity/new')} style={[tileStyle(false, C.card), { borderStyle: 'dashed' }]}>
                <T size={26}>➕</T>
                <T weight='bold' size={12} color={C.muted}>
                  Make one
                </T>
              </Pressable>
            )}
          </View>
        </View>

        <View>
          <T style={styles.label}>Your goal</T>
          <Input
            value={title}
            onChangeText={(t) => {
              setTitle(t)
              setTitleTouched(true)
            }}
            placeholder='practice your drum fundamentals'
            maxLength={80}
          />
          {base.ideas ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
              {base.ideas.map((idea) => (
                <Chip key={idea.key} label={`${idea.prop ?? ''} ${idea.label}`.trim()} active={activity.id === `${base.id}:${idea.key}`} onPress={() => applyIdea(idea)} />
              ))}
            </View>
          ) : null}
          <T size={13} color={C.muted} style={{ marginTop: 6 }}>
            Doy will say: "Don't forget to {title.trim() || '…'}!"
          </T>
        </View>

        <View>
          <T style={styles.label}>Checklist (optional)</T>
          {steps.length ? (
            <Card style={{ padding: 6, marginBottom: 10 }}>
              {steps.map((st, i) => (
                <View key={st} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 8, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
                  <View style={{ width: 22, height: 22, borderRadius: 7, borderWidth: 2, borderColor: C.muted }} />
                  <T weight='bold' style={{ flex: 1 }}>
                    {st}
                  </T>
                  <Pressable onPress={() => removeStep(i)} hitSlop={10}>
                    <T weight='black' color={C.muted}>
                      ✕
                    </T>
                  </Pressable>
                </View>
              ))}
            </Card>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Input value={stepDraft} onChangeText={setStepDraft} placeholder={steps.length ? 'Add another step' : 'e.g. clean the litter box'} maxLength={40} style={{ flex: 1 }} onSubmitEditing={() => addStep(stepDraft)} returnKeyType='done' />
            <Button title='Add' small color='white' onPress={() => addStep(stepDraft)} disabled={!stepDraft.trim()} />
          </View>
          {base.steps?.some((x) => !steps.includes(x)) ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
              {base.steps
                .filter((x) => !steps.includes(x))
                .map((x) => (
                  <Chip key={x} label={`+ ${x}`} onPress={() => addStep(x)} />
                ))}
            </View>
          ) : null}
          <T size={13} color={C.muted} style={{ marginTop: 6 }}>
            {steps.length ? 'These show up as checkboxes on your card. Tick them all and it counts as done!' : 'Break it into steps that show up as checkboxes, like "dishes" or "laundry".'}
          </T>
        </View>

        <View>
          <T style={styles.label}>How often?</T>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
            {PRESETS.map((p) => (
              <Chip key={p.label} label={p.label} active={days === p.days} onPress={() => setDays(p.days)} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {DAY_LETTERS.map((d, i) => {
              const on = (days & (1 << i)) !== 0
              return (
                <Pressable key={i} onPress={() => setDays((x) => x ^ (1 << i) || x)} style={{ flex: 1, aspectRatio: 1, maxWidth: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderBottomWidth: 4, borderColor: on ? C.orange : C.line, backgroundColor: on ? C.orange : C.card }}>
                  <T weight='black' color={on ? C.onAccent : C.muted}>
                    {d}
                  </T>
                </Pressable>
              )
            })}
          </View>
        </View>

        <View>
          <T style={styles.label}>Deadline</T>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
            <Chip label='Any time today' active={deadline === null} onPress={() => setDeadline(null)} />
            {QUICK_TIMES.map((m) => (
              <Chip key={m} label={fmtTime(m).replace(':00', '')} active={deadline === m} onPress={() => setDeadline(m)} />
            ))}
          </View>
          {deadline !== null ? (
            <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Button title='−' small color='white' onPress={() => setDeadline((d) => ((d ?? 0) + 1440 - 15) % 1440)} />
              <T weight='black' size={26}>
                {fmtTime(deadline)}
              </T>
              <Button title='+' small color='white' onPress={() => setDeadline((d) => ((d ?? 0) + 15) % 1440)} />
            </Card>
          ) : null}
          <T size={13} color={C.muted} style={{ marginTop: 6 }}>
            {remind === 'once' ? `I'll remind you once, around ${fmtTime(((deadline ?? SOFT_DEADLINE) + 1440 - lead) % 1440)}.${deadline === null ? ' Finish before midnight to keep your streak.' : ''}` : deadline === null ? "I'll start nudging you around 3:30 PM and stop by bedtime. Finish before midnight to keep your streak." : `I'll start bugging you around ${fmtTime((deadline + 1440 - 360) % 1440)}, and get louder as ${fmtTime(deadline)} gets close.`}
          </T>
        </View>

        <View>
          <T style={styles.label}>Reminders</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {REMIND.map((r) => (
              <Pressable key={r.id} onPress={() => setRemind(r.id)} style={{ flex: 1, padding: 10, borderRadius: 14, borderWidth: 2, borderBottomWidth: 4, borderColor: remind === r.id ? C.blue : C.line, backgroundColor: remind === r.id ? wash(C.blue) : C.card, gap: 2 }}>
                <T weight='black' size={14} color={remind === r.id ? C.blue : C.ink} center>
                  {r.label}
                </T>
                <T size={11} color={C.muted} center>
                  {r.hint}
                </T>
              </Pressable>
            ))}
          </View>
          {remind === 'once' ? (
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
              {LEADS.map((l) => (
                <Chip key={l} label={l === 60 ? '1 hour before' : `${l} min before`} active={lead === l} color={C.blue} onPress={() => setLead(l)} />
              ))}
            </View>
          ) : null}
        </View>

        <View>
          <T style={styles.label}>Proof?</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {PROOF.map((p) => (
              <Pressable key={p.id} onPress={() => setProof(p.id)} style={{ flex: 1, padding: 10, borderRadius: 14, borderWidth: 2, borderBottomWidth: 4, borderColor: proof === p.id ? C.purple : C.line, backgroundColor: proof === p.id ? wash(C.purple) : C.card, gap: 2 }}>
                <T weight='black' size={14} color={proof === p.id ? C.purple : C.ink} center>
                  {p.label}
                </T>
                <T size={11} color={C.muted} center>
                  {p.hint}
                </T>
              </Pressable>
            ))}
          </View>
        </View>

        {err ? (
          <T weight='bold' color={C.red} center>
            {err}
          </T>
        ) : null}
        {!isNew ? (
          <Pressable onPress={remove}>
            <T weight='bold' color={C.red} center>
              Delete this goal
            </T>
          </Pressable>
        ) : null}
      </ScrollView>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 18, paddingBottom: insets.bottom + 18, backgroundColor: C.bg, borderTopWidth: 2, borderTopColor: C.line }}>
        <View style={{ maxWidth: 604, width: '100%', alignSelf: 'center' }}>
          <Button title={isNew ? "Let's do this!" : 'Save'} color='green' loading={saving} onPress={save} />
        </View>
      </View>
    </View>
  )
}

function tileStyle(active: boolean, bg: string) {
  return { width: 84, height: 92, borderRadius: 16, borderWidth: 2, borderBottomWidth: 4, borderColor: active ? C.orange : C.line, backgroundColor: active ? tile(bg) : C.card, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 2 }
}

function Tile({ a, active, onPress }: { a: Activity; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={tileStyle(active, a.color)}>
      <Character activity={a} size={54} playing={active} mood={active ? 'happy' : 'normal'} />
      <T weight='bold' size={12} numberOfLines={1} color={active ? C.ink : C.muted}>
        {a.name}
      </T>
    </Pressable>
  )
}
