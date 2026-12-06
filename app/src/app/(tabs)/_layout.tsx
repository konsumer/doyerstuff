import { Redirect } from 'expo-router'
import { Tabs } from 'expo-router/tabs'
import { ActivityIndicator, Text, View } from 'react-native'
import { useSession } from '../../lib/session'
import { C, F, wash } from '../../lib/theme'

function Icon({ emoji, focused }: { emoji: string; focused: boolean }) {
  return (
    <View style={{ width: 52, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 2, borderColor: focused ? C.blue : 'transparent', backgroundColor: focused ? wash(C.blue) : 'transparent' }}>
      <Text style={{ fontSize: 22, lineHeight: 28, opacity: focused ? 1 : 0.55 }}>{emoji}</Text>
    </View>
  )
}

export default function TabsLayout() {
  const { ready, user } = useSession()
  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={C.orange} />
      </View>
    )
  }
  if (!user) return <Redirect href='/welcome' />
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.blue,
        tabBarInactiveTintColor: C.muted,
        // always stack icon over label (wide screens default to side-by-side, which misaligned the icon box)
        tabBarLabelPosition: 'below-icon',
        tabBarStyle: { backgroundColor: C.card, borderTopWidth: 2, borderTopColor: C.line, height: 78, paddingTop: 8 },
        tabBarIconStyle: { width: 52, height: 34 },
        tabBarLabelStyle: { fontFamily: F.bold, fontSize: 12, marginTop: 4 },
        sceneStyle: { backgroundColor: C.bg }
      }}
    >
      <Tabs.Screen name='index' options={{ title: 'Today', tabBarIcon: ({ focused }) => <Icon emoji='🏠' focused={focused} /> }} />
      <Tabs.Screen name='friends' options={{ title: 'Buddies', tabBarIcon: ({ focused }) => <Icon emoji='🤝' focused={focused} /> }} />
      <Tabs.Screen name='me' options={{ title: 'Me', tabBarIcon: ({ focused }) => <Icon emoji='🐤' focused={focused} /> }} />
    </Tabs>
  )
}
