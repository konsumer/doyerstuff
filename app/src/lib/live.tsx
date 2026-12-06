import { router } from 'expo-router'
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { Animated, AppState, Platform, Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Bird, { type Mood } from '../components/Bird'
import { T } from '../components/ui'
import { CLIENT_ID, getToken, liveUrl } from './api'
import { useSession } from './session'
import { playTap } from './sound'
import { C } from './theme'

export type Scope = 'today' | 'me' | 'friends' | 'feed'
export interface LiveEvent {
  type: 'friend' | 'cheer' | 'poke' | 'checkin' | 'nag' | 'streak' | 'team' | 'sync'
  scopes: Scope[]
  text?: string
  url?: string
  from?: string
}

type Listener = (e: LiveEvent) => void
const Ctx = createContext<{ subscribe: (fn: Listener) => () => void; connected: boolean }>({ subscribe: () => () => {}, connected: false })

// Refresh something when the server says it changed. `scopes` picks which events matter.
export function useLive(scopes: Scope[], onChange: () => void) {
  const { subscribe } = useContext(Ctx)
  const cb = useRef(onChange)
  cb.current = onChange
  const key = scopes.join(',')
  useEffect(() => subscribe((e) => e.scopes.some((s) => key.split(',').includes(s)) && cb.current()), [subscribe, key])
}

export function useLiveStatus() {
  return useContext(Ctx).connected
}

// Browsers without a push service (plain Chromium) can still show notifications while Doyer is open in a tab.
// Only used when this tab is hidden and there's no real push subscription (that one already shows them).
async function tabNotify(e: LiveEvent) {
  if (Platform.OS !== 'web' || document.visibilityState === 'visible') return
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  if (e.type === 'sync') return
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    if (await reg?.pushManager?.getSubscription()) return
    const opts = { body: e.text, icon: '/icon-192.png', badge: '/icon-192.png', tag: `live-${e.type}`, data: { url: e.url ?? '/' } }
    if (reg) await reg.showNotification('Doyer', opts)
    else new Notification('Doyer', opts)
  } catch {}
}

const MOODS: Record<LiveEvent['type'], Mood> = { friend: 'happy', cheer: 'party', poke: 'worried', checkin: 'happy', nag: 'worried', streak: 'sad', team: 'party', sync: 'normal' }

// One websocket per signed-in app. Reconnects with backoff, pings to stay alive, reconnects when the app comes back.
export function LiveProvider({ children }: { children: React.ReactNode }) {
  const { user, refresh } = useSession()
  const listeners = useRef(new Set<Listener>()).current
  const [connected, setConnected] = useState(false)
  const [toast, setToast] = useState<LiveEvent | null>(null)
  const refreshRef = useRef(refresh)
  refreshRef.current = refresh
  const [subscribe] = useState(() => (fn: Listener) => {
    listeners.add(fn)
    return () => {
      listeners.delete(fn)
    }
  })

  useEffect(() => {
    if (!user) return
    let ws: WebSocket | null = null
    let retry = 0
    let timer: ReturnType<typeof setTimeout> | null = null
    let ping: ReturnType<typeof setInterval> | null = null
    let stopped = false

    const connect = () => {
      const token = getToken()
      if (stopped || !token) return
      if (timer) clearTimeout(timer)
      ws = new WebSocket(liveUrl(), ['doyer', token])
      ws.onopen = () => {
        retry = 0
        setConnected(true)
        ping = setInterval(() => ws?.readyState === 1 && ws.send('ping'), 25_000)
      }
      ws.onmessage = (m) => {
        if (m.data === 'pong') return
        let e: LiveEvent
        try {
          e = JSON.parse(String(m.data))
        } catch {
          return
        }
        if (e.type === 'sync' && e.from === CLIENT_ID) return
        if (e.scopes.includes('me')) refreshRef.current().catch(() => {})
        listeners.forEach((fn) => fn(e))
        if (e.text) {
          setToast(e)
          playTap()
          tabNotify(e)
        }
      }
      ws.onclose = () => {
        setConnected(false)
        if (ping) clearInterval(ping)
        if (stopped) return
        retry = Math.min(retry + 1, 6)
        timer = setTimeout(connect, 1000 * 2 ** (retry - 1)) // 1s, 2s, 4s … 32s
      }
      ws.onerror = () => ws?.close()
    }

    const wake = () => {
      if (!ws || ws.readyState === WebSocket.CLOSED) {
        retry = 0
        connect()
      }
    }
    connect()
    const sub = AppState.addEventListener('change', (s) => s === 'active' && wake())
    if (Platform.OS === 'web') window.addEventListener('online', wake)
    return () => {
      stopped = true
      sub.remove()
      if (Platform.OS === 'web') window.removeEventListener('online', wake)
      if (timer) clearTimeout(timer)
      if (ping) clearInterval(ping)
      ws?.close()
      setConnected(false)
    }
  }, [user?.id])

  return (
    <Ctx.Provider value={{ subscribe, connected }}>
      {children}
      <Toast event={toast} onDone={() => setToast(null)} />
    </Ctx.Provider>
  )
}

function Toast({ event, onDone }: { event: LiveEvent | null; onDone: () => void }) {
  const insets = useSafeAreaInsets()
  const y = useRef(new Animated.Value(-160)).current
  const native = Platform.OS !== 'web'

  useEffect(() => {
    if (!event) return
    Animated.spring(y, { toValue: 0, friction: 7, useNativeDriver: native }).start()
    const t = setTimeout(hide, 4500)
    return () => clearTimeout(t)
  }, [event])

  function hide() {
    Animated.timing(y, { toValue: -160, duration: 200, useNativeDriver: native }).start(() => onDone())
  }

  if (!event) return null
  return (
    <Animated.View pointerEvents='box-none' style={{ position: 'absolute', left: 0, right: 0, top: insets.top + 8, alignItems: 'center', transform: [{ translateY: y }] }}>
      <Pressable
        onPress={() => {
          hide()
          if (event.url) router.push(event.url as any)
        }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: 520, marginHorizontal: 12, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, backgroundColor: C.card, borderWidth: 2, borderBottomWidth: 4, borderColor: C.line, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6 }}
      >
        <Bird size={40} mood={MOODS[event.type]} />
        <View style={{ flexShrink: 1 }}>
          <T weight='bold' size={15}>
            {event.text}
          </T>
        </View>
      </Pressable>
    </Animated.View>
  )
}
