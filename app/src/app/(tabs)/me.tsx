import * as Clipboard from 'expo-clipboard'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState, useSyncExternalStore } from 'react'
import { Platform, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Bird from '../../components/Bird'
import Character from '../../components/Character'
import { Bar, Button, Card, Chip, Flame, Gems, Input, styles, T } from '../../components/ui'
import { findActivity } from '../../lib/activities'
import { api, getToken, type Goal, type User } from '../../lib/api'
import { enablePush, pushState, type PushState } from '../../lib/push'
import { useLive } from '../../lib/live'
import { testNag } from '../../lib/localNags'
import { useSession } from '../../lib/session'
import { BIRD_COLORS, C, themePref, tile } from '../../lib/theme'
import { fmtDays, fmtTime } from '../../lib/time'

export default function Me() {
  const insets = useSafeAreaInsets()
  const { user, setUser, signOut, config, custom } = useSession()
  const [goals, setGoals] = useState<Goal[]>([])
  const [name, setName] = useState(user?.name ?? '')
  const [push, setPush] = useState<PushState>('off')
  const [showKey, setShowKey] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const theme = useSyncExternalStore(themePref.subscribe, themePref.get, themePref.get)

  useLive(['today'], () => {
    api<{ goals: Goal[] }>('/today')
      .then((r) => setGoals(r.goals))
      .catch(() => {})
  })

  useFocusEffect(
    useCallback(() => {
      api<{ goals: Goal[] }>('/today')
        .then((r) => setGoals(r.goals))
        .catch(() => {})
      pushState(config?.vapidPublicKey)
        .then(setPush)
        .catch(() => setPush('unsupported'))
    }, [config?.vapidPublicKey])
  )

  if (!user) return null

  async function update(body: Partial<User>) {
    const r = await api<{ user: User }>('/me', { method: 'PATCH', body })
    setUser(r.user)
  }

  async function turnOn() {
    try {
      setPush(await enablePush(config?.vapidPublicKey ?? null))
    } catch (e) {
      setNote((e as Error).message)
    }
  }

  async function test() {
    if (Platform.OS !== 'web') {
      await testNag()
      setNote('Doy will nag you in 3 seconds. Go ahead and leave the app to see it.')
      return
    }
    const r = await api<{ sent: number; failed?: number; devices?: number }>('/push/test', { method: 'POST' })
    setNote(r.sent ? `Sent to ${r.sent} device${r.sent === 1 ? '' : 's'}! It should pop up in a few seconds. Nothing? Check your system's notification settings (on a Mac: System Settings → Notifications → Chrome/Doyer) and Focus / Do Not Disturb.` : r.failed ? 'The push service refused it. Try turning reminders off and on again on this device.' : 'No devices are registered for reminders yet.')
  }

  async function deleteAccount() {
    await api('/me', { method: 'DELETE' })
    await signOut()
    router.replace('/welcome')
  }

  const best = goals.reduce((m, g) => Math.max(m, g.best), 0)
  const pushLabel = { on: 'On ✅', off: 'Off', blocked: 'Blocked in browser settings', install: 'Add to Home Screen first', unsupported: 'Not supported in this browser' }[push]

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 18, paddingTop: insets.top + 18, gap: 16, paddingBottom: 60, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Bird size={120} color={user.color} mood='happy' />
        <T weight='black' size={26}>
          {user.name}
        </T>
        <View style={{ flexDirection: 'row', gap: 18, alignItems: 'center' }}>
          <T weight='black' size={16} color={C.purple}>
            ⭐ Level {user.level.level}
          </T>
          <Gems n={user.gems} />
          <T weight='black' size={16} color={C.blue}>
            🧊 {user.freezes}
          </T>
        </View>
        <View style={{ width: '80%', marginTop: 6 }}>
          <Bar value={user.level.into / user.level.need} />
          <T size={12} weight='bold' color={C.muted} center style={{ marginTop: 4 }}>
            {user.level.into}/{user.level.need} XP to level {user.level.level + 1}
          </T>
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Stat label='Total XP' value={String(user.xp)} icon='⚡' />
        <Stat label='Best streak' value={String(best)} icon='🏆' />
        <Pressable style={{ flex: 1 }} onPress={() => router.push('/shop')}>
          <Stat label='Shop' value='Open' icon='🛍️' />
        </Pressable>
      </View>

      <View>
        <T style={styles.label}>Your goals</T>
        <View style={{ gap: 8 }}>
          {goals.map((g) => {
            const a = findActivity(g.activity, custom)
            return (
              <Pressable key={g.id} onPress={() => router.push(`/goal/${g.id}`)}>
                <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 }}>
                  <View style={{ backgroundColor: tile(a.color), borderRadius: 12 }}>
                    <Character activity={a} size={44} playing={false} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <T weight='black' size={15} numberOfLines={1}>
                      {g.title}
                    </T>
                    <T size={12} weight='bold' color={C.muted}>
                      {fmtDays(g.days)}
                      {g.deadline !== null ? ` · by ${fmtTime(g.deadline)}` : ''}
                      {g.proof !== 'never' ? ` · 📸 ${g.proof}` : ''}
                    </T>
                  </View>
                  <Flame n={g.streak} size={16} dim={g.streak === 0} />
                </Card>
              </Pressable>
            )
          })}
          <Button title='New goal' icon='➕' color='white' small onPress={() => router.push('/goal/new')} />
        </View>
      </View>

      <Card style={{ gap: 10 }}>
        <T weight='black' size={17}>
          🔔 Reminders: {pushLabel}
        </T>
        {push === 'off' ? <Button title='Turn on reminders' color='blue' small onPress={turnOn} /> : null}
        {push === 'on' ? <Button title='Send me a test nag' color='white' small onPress={test} /> : null}
        {note ? (
          <T size={14} weight='bold' color={C.muted}>
            {note}
          </T>
        ) : null}
      </Card>

      <Card style={{ gap: 12 }}>
        <T weight='black' size={17}>
          Profile
        </T>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Input value={name} onChangeText={setName} maxLength={30} style={{ flex: 1 }} />
          <Button title='Save' small color='green' disabled={!name.trim() || name === user.name} onPress={() => update({ name: name.trim() })} />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {BIRD_COLORS.map((c) => (
            <Pressable key={c} onPress={() => update({ color: c })} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: c, borderWidth: 4, borderColor: user.color === c ? C.ink : C.card }} />
          ))}
        </View>
      </Card>

      <Card style={{ gap: 10 }}>
        <T weight='black' size={17}>
          🌗 Theme
        </T>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Chip label='Match my device' active={theme === 'system'} onPress={() => themePref.set('system')} />
          <Chip label='☀️ Light' active={theme === 'light'} onPress={() => themePref.set('light')} />
          <Chip label='🌙 Dark' active={theme === 'dark'} onPress={() => themePref.set('dark')} />
        </View>
      </Card>

      <Card style={{ gap: 10 }}>
        <T weight='black' size={17}>
          🔑 Your secret key
        </T>
        <T size={14} color={C.muted}>
          There are no passwords here. Use this key to log in on another device. Keep it secret!
        </T>
        {showKey ? (
          <T weight='bold' size={14} style={{ fontFamily: 'monospace' } as any}>
            {getToken()}
          </T>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title={showKey ? 'Hide' : 'Show'} small color='white' onPress={() => setShowKey((s) => !s)} style={{ flex: 1 }} />
          <Button
            title='Copy'
            small
            color='white'
            style={{ flex: 1 }}
            onPress={async () => {
              await Clipboard.setStringAsync(getToken() ?? '')
              setNote('Key copied 📋')
            }}
          />
        </View>
      </Card>

      <Button
        title='Log out'
        color='white'
        onPress={async () => {
          await signOut()
          router.replace('/welcome')
        }}
      />
      {confirmDelete ? (
        <Card style={{ gap: 10, borderColor: C.red }}>
          <T weight='bold'>This deletes your account, goals, streaks and proof forever. Doy will cry. Sure?</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title='Keep it' small color='white' style={{ flex: 1 }} onPress={() => setConfirmDelete(false)} />
            <Button title='Delete' small color='red' style={{ flex: 1 }} onPress={deleteAccount} />
          </View>
        </Card>
      ) : (
        <Pressable onPress={() => setConfirmDelete(true)}>
          <T weight='bold' size={14} color={C.red} center>
            Delete my account
          </T>
        </Pressable>
      )}
    </ScrollView>
  )
}

function Stat({ label, value, icon }: { label: string; value: string; icon: string }) {
  return (
    <Card style={{ flex: 1, alignItems: 'center', padding: 10, gap: 2 }}>
      <Text style={{ fontSize: 22 }}>{icon}</Text>
      <T weight='black' size={18}>
        {value}
      </T>
      <T weight='bold' size={12} color={C.muted}>
        {label}
      </T>
    </Card>
  )
}
