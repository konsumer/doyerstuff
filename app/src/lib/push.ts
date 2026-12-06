import Constants from 'expo-constants'
import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'
import { router } from 'expo-router'
import { api } from './api'
import { BUDDY_CHANNEL, setupChannels } from './localNags'

export type PushState = 'on' | 'off' | 'blocked' | 'install' | 'unsupported'

function b64ToBytes(b64: string): Uint8Array {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

function standalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/')
  return existing ?? navigator.serviceWorker.register('/sw.js', { scope: '/' })
}

export async function pushState(vapidPublicKey?: string | null): Promise<PushState> {
  if (Platform.OS !== 'web') {
    const p = await Notifications.getPermissionsAsync()
    return p.granted ? 'on' : p.canAskAgain ? 'off' : 'blocked'
  }
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return isIos() && !standalone() ? 'install' : 'unsupported'
  }
  if (Notification.permission === 'denied') return 'blocked'
  if (Notification.permission !== 'granted') return 'off'
  const reg = await registration()
  const sub = await reg.pushManager.getSubscription()
  if (!sub) return 'off'
  // made with an older server key? it can never receive anything, so quietly swap it (permission is already granted)
  if (vapidPublicKey && !sameKey(sub, vapidPublicKey)) {
    try {
      await sub.unsubscribe()
      return await enablePush(vapidPublicKey)
    } catch {
      return 'off'
    }
  }
  return 'on'
}

function sameKey(sub: PushSubscription, vapidPublicKey: string) {
  const k = sub.options.applicationServerKey
  if (!k) return true
  const a = new Uint8Array(k)
  const b = b64ToBytes(vapidPublicKey)
  return a.length === b.length && a.every((x, i) => x === b[i])
}

// Asks for permission (must be called from a tap) and registers this device for nags
export async function enablePush(vapidPublicKey: string | null): Promise<PushState> {
  if (Platform.OS !== 'web') {
    await setupChannels()
    const { granted } = await Notifications.requestPermissionsAsync()
    if (!granted) return 'blocked'
    // nags are scheduled on the device (localNags.ts). Remote push is a bonus for buddy stuff (pokes, cheers, team-ups);
    // it needs an EAS project id and, on Android, Firebase credentials. Without them, local reminders still work.
    try {
      const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId
      const token = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)
      await api('/push', { body: { kind: 'expo', endpoint: token.data, localNags: true } })
    } catch (e) {
      console.warn('remote push unavailable, using local reminders only', e)
    }
    return 'on'
  }
  if (!vapidPublicKey) throw new Error('Push is not configured on the server yet')
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') return perm === 'denied' ? 'blocked' : 'off'
  const reg = await registration()
  await navigator.serviceWorker.ready
  const opts = { userVisibleOnly: true, applicationServerKey: b64ToBytes(vapidPublicKey) as BufferSource }
  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    try {
      sub = await reg.pushManager.subscribe(opts)
    } catch {
      // a stale subscription (e.g. from an older key) can make the push service refuse: clear it and try once more
      try {
        await (await reg.pushManager.getSubscription())?.unsubscribe()
        sub = await reg.pushManager.subscribe(opts)
      } catch (e) {
        throw new Error(pushHelp(e))
      }
    }
  }
  const json = sub.toJSON()
  await api('/push', { body: { kind: 'web', endpoint: json.endpoint, keys: json.keys } })
  return 'on'
}

export function setupForegroundHandler() {
  if (Platform.OS === 'web') return
  setupChannels().catch(() => {})
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false })
  })
  // tapping a notification opens the screen it points at
  const open = (r: Notifications.NotificationResponse | null) => {
    const url = r?.notification.request.content.data?.url
    if (typeof url === 'string') router.push(url as any)
  }
  Notifications.getLastNotificationResponseAsync()
    .then(open)
    .catch(() => {})
  const sub = Notifications.addNotificationResponseReceivedListener(open)
  return () => sub.remove()
}

export { BUDDY_CHANNEL }

// turn the browser's cryptic refusal into something a person can act on
function pushHelp(e: unknown): string {
  const msg = String((e as Error)?.message ?? e)
  if ((navigator as any).brave) return 'Brave blocks reminders by default. Open brave://settings/privacy, turn on "Use Google services for push messaging", restart Brave, then try again.'
  // plain Chromium builds (no Google API keys) can't use Google's push service at all
  const brands: string[] = ((navigator as any).userAgentData?.brands ?? []).map((b: { brand: string }) => b.brand)
  const branded = brands.some((b) => /Google Chrome|Microsoft Edge|Opera|Vivaldi|Samsung/i.test(b))
  if (/push service/i.test(msg) && brands.includes('Chromium') && !branded) return "This looks like plain Chromium, which can't receive push notifications (it doesn't come with Google's push service). While Doyer is open in a tab, I'll still pop up notifications. For reminders when it's closed, use Google Chrome, Firefox or Safari, or add Doyer to your phone's home screen."
  if (/push service/i.test(msg)) return `Your browser couldn't reach its push service. Usually that's a private window, a browser without Google push (Brave, Arc, ungoogled Chromium), or an ad/tracker blocker, VPN or firewall blocking it. Try Safari or Firefox, or another network. (${msg})`
  return `Couldn't turn on reminders: ${msg}`
}
