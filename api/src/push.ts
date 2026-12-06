import { buildPushPayload } from '@block65/webcrypto-web-push'
import type { Env } from './env'

export interface Note {
  title: string
  body: string
  url?: string
  tag?: string
  // nags: skipped for devices that schedule their own (the native app)
  nag?: boolean
}

interface Sub {
  id: string
  kind: string
  endpoint: string
  p256dh: string | null
  auth: string | null
  local_nags: number
}

// 'ok' = the push service took it, 'gone' = subscription is dead (remove it), 'fail' = rejected for another reason
type Result = 'ok' | 'gone' | 'fail'

async function sendWeb(env: Env, s: Sub, note: Note): Promise<Result> {
  const payload = await buildPushPayload({ data: note as any, options: { ttl: 60 * 60, urgency: 'high', topic: note.tag?.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || undefined } }, { endpoint: s.endpoint, expirationTime: null, keys: { auth: s.auth ?? '', p256dh: s.p256dh ?? '' } }, { subject: env.VAPID_SUBJECT, publicKey: env.VAPID_PUBLIC, privateKey: env.VAPID_PRIVATE })
  const res = await fetch(s.endpoint, payload)
  if (res.ok) return 'ok'
  if (res.status === 404 || res.status === 410) return 'gone'
  console.error('web push rejected', res.status, (await res.text()).slice(0, 200))
  return 'fail'
}

async function sendExpo(s: Sub, note: Note): Promise<Result> {
  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ to: s.endpoint, title: note.title, body: note.body, sound: 'default', priority: 'high', channelId: note.nag ? 'nags' : 'buddies', data: { url: note.url } })
  })
  const json: any = await res.json().catch(() => null)
  if (json?.data?.status === 'ok') return 'ok'
  if (json?.data?.details?.error === 'DeviceNotRegistered') return 'gone'
  console.error('expo push rejected', res.status, JSON.stringify(json?.data ?? json).slice(0, 200))
  return 'fail'
}

export interface PushReport {
  sent: number
  failed: number
  devices: number
}

export async function pushToUser(env: Env, userId: string, note: Note): Promise<number> {
  return (await pushReport(env, userId, note)).sent
}

export async function pushReport(env: Env, userId: string, note: Note): Promise<PushReport> {
  const { results } = await env.DB.prepare('SELECT id, kind, endpoint, p256dh, auth, local_nags FROM push_subs WHERE user_id = ?').bind(userId).all<Sub>()
  let sent = 0
  let failed = 0
  const targets = results.filter((s) => !(note.nag && s.local_nags))
  await Promise.all(
    targets.map(async (s) => {
      try {
        const r = s.kind === 'expo' ? await sendExpo(s, note) : await sendWeb(env, s, note)
        if (r === 'ok') sent++
        else failed++
        if (r === 'gone') await env.DB.prepare('DELETE FROM push_subs WHERE id = ?').bind(s.id).run()
      } catch (e) {
        failed++
        console.error('push failed', s.kind, e)
      }
    })
  )
  return { sent, failed, devices: targets.length }
}
