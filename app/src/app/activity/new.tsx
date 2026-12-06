import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Character from '../../components/Character'
import { Button, Chip, Input, styles, T } from '../../components/ui'
import { ANIMS, TILE_COLORS, type Activity, type Anim } from '../../lib/activities'
import { api } from '../../lib/api'
import { useSession } from '../../lib/session'
import { C, tile } from '../../lib/theme'

export const EMOJI_IDEAS = ['🎻', '🎺', '🎷', '🪈', '🥋', '🥾', '🏀', '⚽', '🎾', '🧶', '📷', '🎮', '🧩', '🪕', '🛹', '🛼', '🤿', '🧠', '🌱', '🦜', '🍎', '💰', '📝']

export default function NewActivity() {
  const insets = useSafeAreaInsets()
  const { refreshActivities } = useSession()
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('🎻')
  const [anim, setAnim] = useState<Anim>('strum')
  const [color, setColor] = useState(TILE_COLORS[0])
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const preview: Activity = { id: 'preview', name, prop: emoji || '⭐', anim, color, title: name }

  async function save() {
    if (!name.trim()) return setErr('What should we call it?')
    if (!emoji.trim()) return setErr('Pick an emoji for Doy to hold')
    setSaving(true)
    try {
      await api('/activities', { body: { name: name.trim(), emoji: emoji.trim(), anim, color } })
      await refreshActivities()
      router.back()
    } catch (e) {
      setErr((e as Error).message)
      setSaving(false)
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => router.back()} style={{ padding: 10 }}>
          <T size={22} weight='black' color={C.muted}>
            ✕
          </T>
        </Pressable>
        <T weight='black' size={18}>
          New activity
        </T>
        <View style={{ width: 42 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, gap: 20, paddingBottom: insets.bottom + 60, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        <View style={{ alignItems: 'center' }}>
          <View style={{ backgroundColor: tile(color), borderRadius: 40, padding: 10 }}>
            <Character activity={preview} size={160} mood='happy' />
          </View>
        </View>
        <View>
          <T style={styles.label}>Name</T>
          <Input value={name} onChangeText={setName} placeholder='Violin' maxLength={40} />
        </View>
        <View>
          <T style={styles.label}>What is Doy holding?</T>
          <Input value={emoji} onChangeText={(t) => setEmoji(lastGrapheme(t))} placeholder='🎻' style={{ fontSize: 28, width: 90, textAlign: 'center' }} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            {EMOJI_IDEAS.map((e) => (
              <Pressable key={e} onPress={() => setEmoji(e)} style={{ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: emoji === e ? tile(color) : C.card, borderWidth: 2, borderColor: emoji === e ? C.orange : C.line }}>
                <T size={24}>{e}</T>
              </Pressable>
            ))}
          </View>
        </View>
        <View>
          <T style={styles.label}>How does Doy move?</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {ANIMS.map((a) => (
              <Chip key={a.id} label={a.name} active={anim === a.id} onPress={() => setAnim(a.id)} />
            ))}
          </View>
        </View>
        <View>
          <T style={styles.label}>Color</T>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            {TILE_COLORS.map((c) => (
              <Pressable key={c} onPress={() => setColor(c)} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c, borderWidth: 3, borderColor: color === c ? C.orange : C.card }} />
            ))}
          </View>
        </View>
        {err ? (
          <T weight='bold' color={C.red} center>
            {err}
          </T>
        ) : null}
        <Button title='Save activity' color='green' loading={saving} onPress={save} />
      </ScrollView>
    </View>
  )
}

function lastGrapheme(t: string): string {
  const Seg = (Intl as any).Segmenter
  const parts: string[] = Seg ? [...new Seg().segment(t)].map((s: any) => s.segment) : [...t]
  return parts[parts.length - 1] ?? ''
}
