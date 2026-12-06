import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api, loadToken, pendingFriend, saveToken, setUnauthorizedHandler, type CustomActivity, type User } from './api'

export interface Config {
  vapidPublicKey: string | null
  prices: { freeze: number; repair: number }
  maxFreezes: number
  chestEvery?: number
  team?: { lengths: number[]; gemsPerDay: number; prizePerDay: number }
}

interface Session {
  ready: boolean
  user: User | null
  config: Config | null
  custom: CustomActivity[]
  setUser: (u: User) => void
  signIn: (token: string) => Promise<void>
  signUp: (name: string, color: string) => Promise<void>
  signOut: () => Promise<void>
  refresh: () => Promise<void>
  refreshActivities: () => Promise<void>
}

const Ctx = createContext<Session>(null as any)

export const useSession = () => useContext(Ctx)

const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false)
  const [user, setUser] = useState<User | null>(null)
  const [config, setConfig] = useState<Config | null>(null)
  const [custom, setCustom] = useState<CustomActivity[]>([])

  const refreshActivities = useCallback(async () => {
    const r = await api<{ activities: CustomActivity[] }>('/activities')
    setCustom(r.activities)
  }, [])

  const afterLogin = useCallback(async () => {
    // keep the server's idea of "today" in sync with wherever the phone is
    const r = await api<{ user: User }>('/me', { method: 'PATCH', body: { tz: tz() } })
    setUser(r.user)
    refreshActivities().catch(() => {})
    const code = await pendingFriend.get()
    if (code) {
      await pendingFriend.clear()
      await api('/friends', { body: { code } }).catch(() => {})
    }
  }, [refreshActivities])

  useEffect(() => {
    ;(async () => {
      api<Config>('/config')
        .then(setConfig)
        .catch(() => {})
      const t = await loadToken()
      if (t) {
        try {
          await afterLogin()
        } catch (e: any) {
          if (e?.status === 401) await saveToken(null)
        }
      }
      setReady(true)
    })()
  }, [afterLogin])

  const signIn = async (token: string) => {
    await api('/me', { auth: token })
    await saveToken(token)
    await afterLogin()
  }

  const signUp = async (name: string, color: string) => {
    const r = await api<{ token: string; user: User }>('/signup', { body: { name, color, tz: tz() } })
    await saveToken(r.token)
    await afterLogin()
  }

  const signOut = async () => {
    await saveToken(null)
    setUser(null)
    setCustom([])
  }

  useEffect(() => {
    setUnauthorizedHandler(() => {
      signOut()
    })
    return () => setUnauthorizedHandler(null)
  }, [])

  const refresh = async () => {
    const r = await api<{ user: User }>('/me')
    setUser(r.user)
  }

  return <Ctx.Provider value={{ ready, user, config, custom, setUser, signIn, signUp, signOut, refresh, refreshActivities }}>{children}</Ctx.Provider>
}
