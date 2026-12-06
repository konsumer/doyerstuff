import { useEffect, useRef, useState } from 'react'
import { Animated, Modal, Platform, Text, View } from 'react-native'
import type { CheckinResult } from '../lib/api'
import type { Activity } from '../lib/activities'
import { playBig, playCoin, playSuccess } from '../lib/sound'
import { C } from '../lib/theme'
import Character from './Character'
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
  const [shown, setShown] = useState(data.prevStreak)
  const flame = useRef(new Animated.Value(1)).current
  const praise = useRef(PRAISE[Math.floor(Math.random() * PRAISE.length)]).current
  const big = !!result.milestone || result.levelUp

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
        <Character activity={activity} size={190} mood='party' />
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
          <Reward label={`+${result.gems}`} color={C.blue} icon='💎' />
        </Pop>
      </View>
      {result.levelUp ? (
        <Pop delay={1300}>
          <T weight='black' size={22} color={C.purple} center style={{ marginTop: 16 }}>
            ⭐ LEVEL UP! You're level {result.user.level.level} ⭐
          </T>
        </Pop>
      ) : null}
      <View style={{ position: 'absolute', left: 24, right: 24, bottom: 32, alignItems: 'center' }}>
        <View style={{ width: '100%', maxWidth: 560 }}>
          <Button title='Continue' color='green' onPress={onClose} />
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
