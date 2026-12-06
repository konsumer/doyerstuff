import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Bird from '../../components/Bird'
import Character from '../../components/Character'
import { Button, Card, Chip, T } from '../../components/ui'
import { findActivity } from '../../lib/activities'
import { api, type CustomActivity, type Friend, type FriendGoal, type Goal } from '../../lib/api'
import { useSession } from '../../lib/session'
import { playTap } from '../../lib/sound'
import { C, tile, wash } from '../../lib/theme'

// Team up with a buddy on one of their goals: pick a length, and either copy their goal or link one of yours.
export default function TeamUp() {
  const insets = useSafeAreaInsets()
  const { goal: goalId } = useLocalSearchParams<{ goal: string }>()
  const { config, custom } = useSession()
  const [friend, setFriend] = useState<Friend | null>(null)
  const [goal, setGoal] = useState<FriendGoal | null>(null)
  const [acts, setActs] = useState<CustomActivity[]>([])
  const [mine, setMine] = useState<Goal[]>([])
  const [length, setLength] = useState<number | null>(7)
  const [link, setLink] = useState<string | null>(null) // null = make me a copy
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const lengths: number[] = config?.team?.lengths ?? [7, 14, 30]
  const perDay = config?.team?.gemsPerDay ?? 5
  const prize = (config?.team?.prizePerDay ?? 5) * (length ?? 0)

  useEffect(() => {
    api<{ friends: Friend[]; activities: CustomActivity[] }>('/friends').then((r) => {
      setActs(r.activities)
      for (const f of r.friends) {
        const g = f.goals.find((g) => g.id === goalId)
        if (g) {
          setFriend(f)
          setGoal(g)
        }
      }
    })
    api<{ goals: Goal[] }>('/today').then((r) => setMine(r.goals.filter((g) => !g.team)))
  }, [goalId])

  async function send() {
    setBusy(true)
    setErr(null)
    try {
      await api('/teams', { body: { goal: goalId, mine: link, length } })
      playTap()
      router.replace('/')
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const act = goal ? findActivity(goal.activity, [...acts, ...custom.map((c) => ({ ...c }))]) : null
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center' }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/friends'))} style={{ padding: 10 }}>
          <T size={22} weight='black' color={C.muted}>
            ✕
          </T>
        </Pressable>
        <T weight='black' size={18} style={{ flex: 1, textAlign: 'center', marginRight: 42 }}>
          Team up
        </T>
      </View>
      {!friend || !goal || !act ? null : (
        <ScrollView contentContainerStyle={{ padding: 18, gap: 18, paddingBottom: 120, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <Bird size={84} mood='happy' />
            <T size={34}>🤝</T>
            <View style={{ backgroundColor: tile(act.color), borderRadius: 20 }}>
              <Character activity={act} size={84} color={friend.color} />
            </View>
          </View>
          <T weight='black' size={22} center>
            You + {friend.name}: "{goal.title}"
          </T>
          <T weight='bold' size={15} color={C.muted} center>
            You each do your own. Every day you <T weight='black'>both</T> do it is a team day worth +{perDay} 💎 each. I'll tell you when {friend.name} finishes, and tell them when you do. Miss a day and the team streak breaks.
          </T>

          <View style={{ gap: 8 }}>
            <T weight='black' size={14} color={C.muted}>
              HOW LONG?
            </T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {lengths.map((n) => (
                <Chip key={n} label={`${n} days`} active={length === n} color={C.green} onPress={() => setLength(n)} />
              ))}
              <Chip label='No end' active={length === null} color={C.green} onPress={() => setLength(null)} />
            </View>
            <T weight='bold' size={13} color={C.muted}>
              {length ? `Finish all ${length} days together for +${prize} 💎 each and a BIG treasure chest 🎁` : 'Just keep the team streak going as long as you can.'}
            </T>
          </View>

          <View style={{ gap: 8 }}>
            <T weight='black' size={14} color={C.muted}>
              YOUR GOAL
            </T>
            <Option on={link === null} onPress={() => setLink(null)} title='Make me my own copy' hint={`Adds "${goal.title}" to your goals`} />
            {mine.map((g) => (
              <Option key={g.id} on={link === g.id} onPress={() => setLink(g.id)} title={g.title} hint='Use this one' />
            ))}
          </View>

          {err ? (
            <Card style={{ borderColor: C.red, backgroundColor: wash(C.red, 0.1) }}>
              <T weight='bold' color={C.redDark}>
                {err}
              </T>
            </Card>
          ) : null}
        </ScrollView>
      )}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 18, paddingBottom: insets.bottom + 18, borderTopWidth: 2, borderTopColor: C.line, backgroundColor: C.bg, alignItems: 'center' }}>
        <View style={{ width: '100%', maxWidth: 604 }}>
          <Button title={friend ? `Invite ${friend.name}` : 'Loading…'} icon='🤝' color='green' disabled={!friend} loading={busy} onPress={send} />
        </View>
      </View>
    </View>
  )
}

function Option({ on, onPress, title, hint }: { on: boolean; onPress: () => void; title: string; hint: string }) {
  return (
    <Pressable onPress={onPress} style={{ padding: 12, borderRadius: 14, borderWidth: 2, borderBottomWidth: 4, borderColor: on ? C.green : C.line, backgroundColor: on ? wash(C.green) : C.card }}>
      <T weight='black' size={15} color={on ? C.greenDark : C.ink}>
        {title}
      </T>
      <T size={12} color={C.muted}>
        {hint}
      </T>
    </Pressable>
  )
}
