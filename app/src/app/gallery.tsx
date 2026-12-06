import { ScrollView, View } from 'react-native'
import Character from '../components/Character'
import { T } from '../components/ui'
import { ACTIVITIES, ANIMS, withIdea, type Activity } from '../lib/activities'
import { C, tile } from '../lib/theme'
import { EMOJI_IDEAS } from './activity/new'

// Hidden page (/gallery) showing every activity scene at once, handy when adding or tuning props.
export default function Gallery() {
  const scenes: Activity[] = [...ACTIVITIES.flatMap((a) => [a, ...(a.ideas ?? []).map((i) => withIdea(a, i))]), ...EMOJI_IDEAS.flatMap((e) => ANIMS.filter((an) => ['strum', 'bounce', 'wiggle'].includes(an.id)).map((an) => ({ id: `${e}-${an.id}`, name: `${e} ${an.name}`, prop: e, anim: an.id, color: '#FFF0C9', title: '', spot: 'body' as const })))]
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 16 }}>
      {scenes.map((a) => (
        <View key={a.id} style={{ alignItems: 'center', backgroundColor: tile(a.color), borderRadius: 16, padding: 6 }}>
          <Character activity={a} size={110} playing={false} />
          <T size={11} weight='bold'>
            {a.id}
          </T>
        </View>
      ))}
    </ScrollView>
  )
}
