import { DurableObject } from 'cloudflare:workers'
import type { Env } from './env'

// What the app receives over the socket. `scopes` says which screens should refresh,
// `text`/`url` (optional) become a tappable toast, `from` is the client that caused it (so it can skip its own echo).
export type Scope = 'today' | 'me' | 'friends' | 'feed'
export interface LiveEvent {
  type: 'friend' | 'cheer' | 'poke' | 'checkin' | 'nag' | 'streak' | 'team' | 'sync'
  scopes: Scope[]
  text?: string
  url?: string
  from?: string
}

export const PROTOCOL = 'doyer'

// One per user: holds that user's open sockets (every device) and fans events out to them.
// Uses the hibernation API, so idle connections cost nothing.
export class Inbox extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // keepalive pings are answered without waking the object
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('expected websocket', { status: 426 })
    const pair = new WebSocketPair()
    const [client, server] = Object.values(pair)
    this.ctx.acceptWebSocket(server)
    return new Response(null, { status: 101, webSocket: client, headers: { 'sec-websocket-protocol': PROTOCOL } })
  }

  async publish(event: LiveEvent): Promise<number> {
    const sockets = this.ctx.getWebSockets()
    const data = JSON.stringify(event)
    for (const ws of sockets) {
      try {
        ws.send(data)
      } catch {}
    }
    return sockets.length
  }

  async webSocketMessage() {}

  async webSocketClose(ws: WebSocket, code: number) {
    try {
      ws.close(code === 1005 ? 1000 : code, 'bye')
    } catch {}
  }
}

export function inbox(env: Env, userId: string) {
  return env.INBOX.get(env.INBOX.idFromName(userId))
}

// fire-and-forget: live updates are a nicety, never let them fail a request
export function emit(env: Env, userIds: string | string[], event: LiveEvent): Promise<void> {
  const ids = Array.isArray(userIds) ? userIds : [userIds]
  return Promise.all(
    ids.map((id) =>
      inbox(env, id)
        .publish(event)
        .catch(() => 0)
    )
  ).then(() => {})
}

// token arrives in the websocket subprotocol list ("doyer, <token>"), since browsers can't set headers on sockets
export function tokenFromProtocol(header: string | undefined): string {
  const parts = (header ?? '').split(',').map((s) => s.trim())
  return parts[0] === PROTOCOL && parts[1] ? parts[1] : ''
}
