import Constants from 'expo-constants'
import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'
import { api } from './api'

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
    const { granted } = await Notifications.requestPermissionsAsync()
    if (!granted) return 'blocked'
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId
    const token = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)
    await api('/push', { body: { kind: 'expo', endpoint: token.data } })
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
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false })
  })
}

// turn the browser's cryptic refusal into something a person can act on
function pushHelp(e: unknown): string {
  const msg = String((e as Error)?.message ?? e)
  if ((navigator as any).brave) return 'Brave blocks reminders by default. Open brave://settings/privacy, turn on "Use Google services for push messaging", restart Brave, then try again.'
  if (/push service/i.test(msg)) return `Your browser couldn't reach its push service. Usually that's a private window, a browser without Google push (Brave, Arc, ungoogled Chromium), or an ad/tracker blocker, VPN or firewall blocking it. Try Safari or Firefox, or another network. (${msg})`
  return `Couldn't turn on reminders: ${msg}`
}
