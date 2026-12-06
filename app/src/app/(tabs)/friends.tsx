import * as Clipboard from 'expo-clipboard'
import { router, useFocusEffect } from 'expo-router'
import { createElement, useCallback, useState } from 'react'
import { Image, Platform, Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Bird from '../../components/Bird'
import Character from '../../components/Character'
import { Button, Card, Flame, Input, T } from '../../components/ui'
import { findActivity } from '../../lib/activities'
import { api, mediaUrl, type CustomActivity, type FeedItem, type Friend } from '../../lib/api'
import { useLive } from '../../lib/live'
import { useSession } from '../../lib/session'
import { playTap } from '../../lib/sound'
import { C, tile, wash } from '../../lib/theme'

function inviteLink(code: string) {
  const origin = Platform.OS === 'web' && typeof location !== 'undefined' ? location.origin : 'https://doyer.app'
  return `${origin}/add/${code}`
}

function ago(ms: number) {
  const m = Math.floor((Date.now() - ms) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

export default function Friends() {
  const insets = useSafeAreaInsets()
  const { user } = useSession()
  const [friends, setFriends] = useState<Friend[]>([])
  const [feed, setFeed] = useState<FeedItem[]>([])
  const [acts, setActs] = useState<CustomActivity[]>([])
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [poked, setPoked] = useState<Record<string, boolean>>({})

  const load = useCallback(async () => {
    const [f, d] = await Promise.all([api<{ friends: Friend[]; activities: CustomActivity[] }>('/friends'), api<{ items: FeedItem[]; activities: CustomActivity[] }>('/feed')])
    setFriends(f.friends)
    setFeed(d.items)
    setActs([...(f.activities ?? []), ...(d.activities ?? [])])
  }, [])

  useLive(['friends', 'feed'], () => {
    load().catch(() => {})
  })

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {})
    }, [load])
  )

  if (!user) return null

  async function add() {
    if (!code.trim()) return
    try {
      const r = await api<{ friend: { name: string } }>('/friends', { body: { code: code.trim() } })
      setMsg({ text: `You and ${r.friend.name} are buddies now! 🤝`, ok: true })
      setCode('')
      load()
    } catch (e) {
      setMsg({ text: (e as Error).message, ok: false })
    }
  }

  async function share() {
    const link = inviteLink(user!.friendCode)
    const text = `Keep me honest! Be my buddy on Doyer: ${link}`
    if (Platform.OS === 'web' && (navigator as any).share) {
      try {
        await (navigator as any).share({ title: 'Doyer', text, url: link })
        return
      } catch {}
    }
    await Clipboard.setStringAsync(link)
    setMsg({ text: 'Invite link copied! Send it to a friend 📋', ok: true })
  }

  async function poke(f: Friend) {
    try {
      await api(`/friends/${f.id}/nudge`, { method: 'POST' })
      playTap()
      setPoked((p) => ({ ...p, [f.id]: true }))
      setMsg({ text: `You poked ${f.name} 👉`, ok: true })
    } catch (e) {
      setMsg({ text: (e as Error).message, ok: false })
    }
  }

  async function cheer(item: FeedItem) {
    if (item.cheered) return
    playTap()
    setFeed((xs) => xs.map((x) => (x.id === item.id ? { ...x, cheered: true, cheers: x.cheers + 1 } : x)))
    api(`/cheers/${item.id}`, { method: 'POST' }).catch(() => {})
  }

  const ranked = [...friends].sort((a, b) => total(b) - total(a))

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 18, paddingTop: insets.top + 18, gap: 16, paddingBottom: 60, maxWidth: 640, width: '100%', alignSelf: 'center' }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => (setRefreshing(true), await load().catch(() => {}), setRefreshing(false))} />}>
      <T weight='black' size={28}>
        Buddies
      </T>

      <Card style={{ gap: 12 }}>
        <T weight='bold' size={15} color={C.muted}>
          Friends keep you going. They can see your streaks, cheer you on, and poke you when you slack. 👀
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View>
            <T weight='bold' size={12} color={C.muted}>
              YOUR CODE
            </T>
            <T weight='black' size={28} color={C.orange} style={{ letterSpacing: 3 }}>
              {user.friendCode}
            </T>
          </View>
          <Button title='Invite' icon='💌' small color='orange' onPress={share} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Input value={code} onChangeText={(t) => setCode(t.toUpperCase())} placeholder="Buddy's code" autoCapitalize='characters' style={{ flex: 1 }} onSubmitEditing={add} maxLength={12} />
          <Button title='Add' small color='green' onPress={add} disabled={!code.trim()} />
        </View>
        {msg ? (
          <T weight='bold' size={14} color={msg.ok ? C.greenDark : C.red}>
            {msg.text}
          </T>
        ) : null}
      </Card>

      {ranked.length === 0 ? (
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 10 }}>
          <Bird size={90} mood='sad' />
          <T weight='bold' color={C.muted} center>
            No buddies yet. Doing hard things is easier when someone is watching!
          </T>
        </View>
      ) : (
        ranked.map((f, i) => {
          const pending = f.goals.some((g) => g.scheduledToday && !g.doneToday)
          return (
            <Card key={f.id} style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <T weight='black' size={18} color={i === 0 ? C.yellow : C.muted}>
                  {i === 0 ? '👑' : `#${i + 1}`}
                </T>
                <Bird size={52} color={f.color} mood={pending ? 'worried' : 'happy'} />
                <View style={{ flex: 1 }}>
                  <T weight='black' size={18}>
                    {f.name}
                  </T>
                  <T weight='bold' size={13} color={C.muted}>
                    Level {f.level}
                  </T>
                </View>
                {pending ? <Button title={poked[f.id] ? 'Poked' : 'Poke'} icon='👉' small color={poked[f.id] ? 'gray' : 'blue'} disabled={poked[f.id]} onPress={() => poke(f)} /> : null}
              </View>
              {f.goals.map((g) => (
                <View key={g.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ backgroundColor: tile(findActivity(g.activity, acts).color), borderRadius: 10 }}>
                    <Character activity={findActivity(g.activity, acts)} size={34} playing={false} color={f.color} />
                  </View>
                  <T weight='bold' size={14} style={{ flex: 1 }} numberOfLines={1}>
                    {g.title}
                  </T>
                  <T size={14}>{g.doneToday ? '✅' : g.scheduledToday ? '⏳' : '😴'}</T>
                  <Flame n={g.streak} size={15} dim={!g.doneToday} />
                  {g.teamed ? (
                    <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, backgroundColor: wash(C.green, 0.15) }}>
                      <T weight='black' size={12} color={C.greenDark}>
                        🤝 Team
                      </T>
                    </View>
                  ) : (
                    <Pressable onPress={() => router.push(`/team/${g.id}`)} hitSlop={6} style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, borderWidth: 2, borderColor: C.green }}>
                      <T weight='black' size={12} color={C.green}>
                        🤝 Team up
                      </T>
                    </Pressable>
                  )}
                </View>
              ))}
            </Card>
          )
        })
      )}

      {feed.length ? (
        <T weight='black' size={20} style={{ marginTop: 6 }}>
          Recent wins
        </T>
      ) : null}
      {feed.map((item) => (
        <Card key={item.id} style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Bird size={40} color={item.user.color} mood='happy' />
            <View style={{ flex: 1 }}>
              <T weight='bold' size={15}>
                <T weight='black'>{item.user.me ? 'You' : item.user.name}</T> did "{item.title}"
              </T>
              <T size={12} color={C.muted}>
                {ago(item.at)}
              </T>
            </View>
            <Flame n={item.streak} size={16} />
          </View>
          {item.proof ? <Proof url={mediaUrl(item.proof.url)} type={item.proof.type} /> : null}
          <Pressable onPress={() => cheer(item)} disabled={item.cheered || item.user.me} style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, borderWidth: 2, borderColor: item.cheered ? C.orange : C.line, backgroundColor: item.cheered ? wash(C.orange) : C.card }}>
            <T size={16}>🎉</T>
            <T weight='black' size={14} color={item.cheered ? C.orange : C.muted}>
              {item.user.me ? `${item.cheers} cheers` : item.cheered ? `Cheered · ${item.cheers}` : `Cheer${item.cheers ? ` · ${item.cheers}` : ''}`}
            </T>
          </Pressable>
        </Card>
      ))}
    </ScrollView>
  )
}

function total(f: Friend) {
  return f.goals.reduce((s, g) => s + g.streak, 0)
}

function Proof({ url, type }: { url: string; type: 'image' | 'video' }) {
  if (type === 'video') {
    if (Platform.OS === 'web') return createElement('video', { src: url, controls: true, playsInline: true, style: { width: '100%', maxHeight: 360, borderRadius: 14, background: '#000' } })
    return (
      <T size={14} color={C.muted}>
        🎬 Video proof
      </T>
    )
  }
  return <Image source={{ uri: url }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 14, backgroundColor: C.gray }} resizeMode='cover' />
}
