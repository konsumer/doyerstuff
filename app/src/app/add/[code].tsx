import { Redirect, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { api, pendingFriend } from '../../lib/api'
import { useSession } from '../../lib/session'
import { C } from '../../lib/theme'

// Invite links look like /add/ABC123. New people sign up first, then the friendship is made.
export default function AddFriend() {
  const { code } = useLocalSearchParams<{ code: string }>()
  const { ready, user } = useSession()
  const [done, setDone] = useState<string | null>(null)

  useEffect(() => {
    if (!ready || !code) return
    if (!user) {
      pendingFriend.set(code).then(() => setDone('/welcome'))
      return
    }
    api('/friends', { body: { code } })
      .catch(() => {})
      .finally(() => setDone('/friends'))
  }, [ready, user, code])

  if (done) return <Redirect href={done as any} />
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg }}>
      <ActivityIndicator color={C.orange} />
    </View>
  )
}
