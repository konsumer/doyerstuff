import { Nunito_600SemiBold, Nunito_800ExtraBold, Nunito_900Black, useFonts } from '@expo-google-fonts/nunito'
import { router, Stack, useSegments } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useSyncExternalStore } from 'react'
import { ActivityIndicator, useColorScheme, View } from 'react-native'
import { setupForegroundHandler } from '../lib/push'
import { LiveProvider } from '../lib/live'
import { SessionProvider, useSession } from '../lib/session'
import { applyScheme, C, themePref } from '../lib/theme'

// anyone not signed in goes to the welcome screen (except invite links, which handle that themselves)
function AuthGate() {
  const { ready, user } = useSession()
  const segments = useSegments()
  const open = segments[0] === 'welcome' || segments[0] === 'add' || segments[0] === 'gallery'
  useEffect(() => {
    if (ready && !user && !open) router.replace('/welcome')
  }, [ready, user, open])
  return null
}

export default function Root() {
  const [loaded] = useFonts({ Nunito_600SemiBold, Nunito_800ExtraBold, Nunito_900Black })
  // follow the system light/dark setting; the palette is swapped before anything below renders
  const system = useColorScheme() === 'dark' ? 'dark' : 'light'
  const pref = useSyncExternalStore(themePref.subscribe, themePref.get, themePref.get)
  useEffect(() => {
    themePref.load()
  }, [])
  const scheme = pref === 'system' ? system : pref
  applyScheme(scheme)
  useEffect(setupForegroundHandler, [])
  if (!loaded) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={C.orange} />
      </View>
    )
  }
  return (
    <SessionProvider>
      <LiveProvider>
        <AuthGate />
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <Stack key={scheme} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
          <Stack.Screen name='(tabs)' />
          <Stack.Screen name='welcome' />
          <Stack.Screen name='goal/[id]' options={{ presentation: 'modal' }} />
          <Stack.Screen name='activity/new' options={{ presentation: 'modal' }} />
          <Stack.Screen name='shop' options={{ presentation: 'modal' }} />
          <Stack.Screen name='team/[goal]' options={{ presentation: 'modal' }} />
        </Stack>
      </LiveProvider>
    </SessionProvider>
  )
}
