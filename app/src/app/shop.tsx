import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Confetti from '../components/Confetti'
import { Button, Card, Gems, T } from '../components/ui'
import { api, type User } from '../lib/api'
import { useSession } from '../lib/session'
import { playCoin } from '../lib/sound'
import { C, wash } from '../lib/theme'

export default function Shop() {
  const insets = useSafeAreaInsets()
  const { user, setUser, config } = useSession()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [bought, setBought] = useState(0)
  if (!user) return null
  const price = config?.prices.freeze ?? 50
  const max = config?.maxFreezes ?? 2
  const full = user.freezes >= max

  async function buyFreeze() {
    setBusy(true)
    setErr(null)
    try {
      const r = await api<{ user: User }>('/shop/freeze', { method: 'POST' })
      setUser(r.user)
      playCoin()
      setBought((b) => b + 1)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ padding: 10 }}>
          <T size={22} weight='black' color={C.muted}>
            ✕
          </T>
        </Pressable>
        <T weight='black' size={18}>
          Shop
        </T>
        <View style={{ paddingRight: 10 }}>
          <Gems n={user.gems} />
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 24, gap: 16, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        <Card style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
            <View style={{ width: 80, height: 80, borderRadius: 20, backgroundColor: wash(C.blue), alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 48 }}>🧊</Text>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <T weight='black' size={20}>
                Streak Freeze
              </T>
              <T size={14} color={C.muted}>
                Miss a day and your streak stays put. It's used up automatically when you need it.
              </T>
              <T weight='bold' size={14} color={C.blue}>
                You have {user.freezes}/{max}
              </T>
            </View>
          </View>
          <Button title={full ? 'Fully stocked' : `Buy for 💎 ${price}`} color='blue' disabled={full || user.gems < price} loading={busy} onPress={buyFreeze} />
        </Card>

        <Card style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
            <View style={{ width: 80, height: 80, borderRadius: 20, backgroundColor: wash(C.orange), alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 48 }}>🩹</Text>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <T weight='black' size={20}>
                Streak Repair
              </T>
              <T size={14} color={C.muted}>
                Broke a streak? You have until the end of your next scheduled day to buy it back for 💎 {config?.prices.repair ?? 100}. The button shows up on the goal.
              </T>
            </View>
          </View>
        </Card>

        {err ? (
          <T weight='bold' color={C.red} center>
            {err}
          </T>
        ) : null}

        <Card style={{ gap: 6, backgroundColor: wash(C.blue, 0.08), borderColor: wash(C.blue, 0.35) }}>
          <T weight='black' size={16}>
            How to earn 💎
          </T>
          <T size={14}>✅ Every check-in: +5</T>
          <T size={14}>📸 Adding proof: +2</T>
          <T size={14}>🏆 Streak milestones (3, 7, 14, 30…): +25</T>
          <T size={14}>⭐ Level up: +20</T>
        </Card>
      </ScrollView>
      {bought > 0 ? <Confetti key={bought} count={40} /> : null}
    </View>
  )
}
