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

async function sendWeb(env: Env, s: Sub, note: Note): Promise<boolean> {
  const payload = await buildPushPayload({ data: note as any, options: { ttl: 60 * 60, urgency: 'high', topic: note.tag?.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || undefined } }, { endpoint: s.endpoint, expirationTime: null, keys: { auth: s.auth ?? '', p256dh: s.p256dh ?? '' } }, { subject: env.VAPID_SUBJECT, publicKey: env.VAPID_PUBLIC, privateKey: env.VAPID_PRIVATE })
  const res = await fetch(s.endpoint, payload)
  return res.status !== 404 && res.status !== 410
}

async function sendExpo(s: Sub, note: Note): Promise<boolean> {
  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ to: s.endpoint, title: note.title, body: note.body, sound: 'default', priority: 'high', channelId: note.nag ? 'nags' : 'buddies', data: { url: note.url } })
  })
  const json: any = await res.json().catch(() => null)
  return json?.data?.details?.error !== 'DeviceNotRegistered' && json?.data?.status !== 'error'
}

export async function pushToUser(env: Env, userId: string, note: Note): Promise<number> {
  const { results } = await env.DB.prepare('SELECT id, kind, endpoint, p256dh, auth, local_nags FROM push_subs WHERE user_id = ?').bind(userId).all<Sub>()
  let sent = 0
  await Promise.all(
    results
      .filter((s) => !(note.nag && s.local_nags))
      .map(async (s) => {
        try {
          const ok = s.kind === 'expo' ? await sendExpo(s, note) : await sendWeb(env, s, note)
          if (ok) sent++
          else await env.DB.prepare('DELETE FROM push_subs WHERE id = ?').bind(s.id).run()
        } catch (e) {
          console.error('push failed', s.kind, e)
        }
      })
  )
  return sent
}
