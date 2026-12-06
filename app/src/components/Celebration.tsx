import { useEffect, useRef, useState } from 'react'
import { Animated, Modal, Platform, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { CheckinResult } from '../lib/api'
import type { Activity } from '../lib/activities'
import { playBig, playCoin, playSuccess } from '../lib/sound'
import { C } from '../lib/theme'
import Character from './Character'
import Chest from './Chest'
import Confetti from './Confetti'
import { Button, buzz, Pop, T } from './ui'

const PRAISE = ['You did it!', 'Nailed it!', 'Look at you go!', 'Unstoppable!', 'Doy is SO proud!', 'Legendary!', 'Heck yes!', 'On fire!']

export interface CelebrationData {
  result: CheckinResult
  activity: Activity
  title: string
  prevStreak: number
}

export default function Celebration({ data, onClose }: { data: CelebrationData | null; onClose: () => void }) {
  return (
    <Modal visible={!!data} animationType='fade' transparent onRequestClose={onClose}>
      {data ? <Inner data={data} onClose={onClose} /> : null}
    </Modal>
  )
}

function Inner({ data, onClose }: { data: CelebrationData; onClose: () => void }) {
  const { result, activity } = data
  const insets = useSafeAreaInsets()
  const [shown, setShown] = useState(data.prevStreak)
  const flame = useRef(new Animated.Value(1)).current
  const praise = useRef(PRAISE[Math.floor(Math.random() * PRAISE.length)]).current
  const teams = result.teams ?? []
  const finished = teams.some((t) => t.finished)
  const big = !!result.milestone || result.levelUp || finished
  const [chestOpen, setChestOpen] = useState(false)
  // the gems shown on the badge are just this check-in's; team bonus and chest are shown with their own reveal
  const extra = teams.reduce((n, t) => n + t.bonus, 0) + (result.chest && !finished ? result.chest.gems : 0)
  const crowded = !!result.chest || teams.length > 0

  useEffect(() => {
    if (big) playBig()
    else playSuccess()
    buzz('success')
    const target = result.streak
    let cur = data.prevStreak
    const timer = setTimeout(() => {
      const iv = setInterval(() => {
        if (cur === target) {
          clearInterval(iv)
          Animated.sequence([Animated.spring(flame, { toValue: 1.5, friction: 3, useNativeDriver: Platform.OS !== 'web' }), Animated.spring(flame, { toValue: 1, friction: 4, useNativeDriver: Platform.OS !== 'web' })]).start()
          return
        }
        cur += cur < target ? 1 : -1
        setShown(cur)
      }, 60)
    }, 500)
    const coin = setTimeout(playCoin, 1100)
    return () => {
      clearTimeout(timer)
      clearTimeout(coin)
    }
  }, [])

  return (
    <View style={{ flex: 1, backgroundColor: big ? C.party : C.bg, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <Confetti count={big ? 140 : 70} />
      <Pop>
        <Character activity={activity} size={crowded ? 130 : 190} mood='party' />
      </Pop>
      <Pop delay={150}>
        <T weight='black' size={34} color={C.orange} center style={{ marginTop: 10 }}>
          {praise}
        </T>
      </Pop>
      {result.milestone ? (
        <Pop delay={300}>
          <View style={{ backgroundColor: C.flame, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 8, marginTop: 10 }}>
            <T weight='black' size={18} color={C.onAccent} center>
              🏆 {result.milestone}-DAY STREAK! 🏆
            </T>
          </View>
        </Pop>
      ) : null}
      {result.counts ? (
        <Animated.View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 18, transform: [{ scale: flame }] }}>
          <Text style={{ fontSize: 56 }}>🔥</Text>
          <T weight='black' size={64} color={C.flame}>
            {shown}
          </T>
        </Animated.View>
      ) : (
        <T weight='bold' size={16} color={C.muted} center style={{ marginTop: 14 }}>
          Bonus day! Your streak is safe either way.
        </T>
      )}
      {result.late ? (
        <T weight='bold' size={15} color={C.muted} center style={{ marginTop: 4, maxWidth: 320 }}>
          A little late, so this is a fresh start. Beat the deadline tomorrow!
        </T>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 12, marginTop: 20 }}>
        <Pop delay={700}>
          <Reward label={`+${result.xp} XP`} color={C.yellow} icon='⚡' />
        </Pop>
        <Pop delay={1000}>
          <Reward label={`+${Math.max(0, result.gems - extra)}`} color={C.blue} icon='💎' />
        </Pop>
      </View>
      {teams.map((t, i) => (
        <Pop key={i} delay={1200}>
          <View style={{ marginTop: 14, backgroundColor: t.teamDay ? C.green : C.card, borderRadius: 16, borderWidth: 2, borderColor: t.teamDay ? C.green : C.line, paddingHorizontal: 14, paddingVertical: 8, maxWidth: 360 }}>
            <T weight='black' size={16} color={t.teamDay ? C.onAccent : C.ink} center>
              {t.finished ? `🏆 You and ${t.partner} finished the ${t.length}-day challenge!` : t.teamDay ? `🤝 Team day with ${t.partner}! 🔥${t.streak}${t.length ? ` · ${t.streak}/${t.length}` : ''}` : `🤝 Your part's done! Now it's ${t.partner}'s turn.`}
            </T>
            {t.bonus ? (
              <T weight='bold' size={13} color={C.onAccent} center>
                +{t.bonus} 💎 team bonus
              </T>
            ) : null}
          </View>
        </Pop>
      ))}
      {result.chest ? (
        <Pop delay={1500}>
          <View style={{ marginTop: 10 }}>
            <Chest prize={result.chest} big={finished} open={chestOpen} onOpen={() => setChestOpen(true)} size={96} />
          </View>
        </Pop>
      ) : null}
      {result.levelUp ? (
        <Pop delay={1300}>
          <T weight='black' size={22} color={C.purple} center style={{ marginTop: 16 }}>
            ⭐ LEVEL UP! You're level {result.user.level.level} ⭐
          </T>
        </Pop>
      ) : null}
      <View style={{ position: 'absolute', left: 24, right: 24, bottom: insets.bottom + 24, alignItems: 'center' }}>
        <View style={{ width: '100%', maxWidth: 560 }}>
          <Button title={result.chest && !chestOpen ? 'Open chest' : 'Continue'} color={result.chest && !chestOpen ? 'orange' : 'green'} onPress={result.chest && !chestOpen ? () => setChestOpen(true) : onClose} />
        </View>
      </View>
    </View>
  )
}

function Reward({ label, color, icon }: { label: string; color: string; icon: string }) {
  return (
    <View style={{ borderWidth: 2, borderBottomWidth: 5, borderColor: color, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: C.card, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Text style={{ fontSize: 22 }}>{icon}</Text>
      <T weight='black' size={20} color={color === C.yellow ? '#D9A000' : color}>
        {label}
      </T>
    </View>
  )
}
