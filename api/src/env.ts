import type { Inbox } from './live'

export interface Env {
  DB: D1Database
  PROOFS: R2Bucket
  ASSETS: Fetcher
  INBOX: DurableObjectNamespace<Inbox>
  VAPID_PUBLIC: string
  VAPID_PRIVATE: string
  VAPID_SUBJECT: string
}
