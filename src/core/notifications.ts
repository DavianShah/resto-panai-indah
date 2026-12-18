/**
 * Inbox for the business: one entry per thing that happened, read or unread.
 *
 * Alerts used to be fire-and-forget toasts: once the toast faded there was no
 * way to see what had happened. Entries now live in a list, each with a stable
 * `key` so the same alert is never added twice, and a `read` flag so a read
 * notification does not come back.
 */
export type NotiKind = 'stock' | 'order' | 'cash' | 'money' | 'staff' | 'build' | 'event'
export type NotiTone = 'warn' | 'good' | 'info'

export interface Noti {
  id: string
  /** Stable identity of the underlying alert; a repeated alert is ignored. */
  key: string
  kind: NotiKind
  tone: NotiTone
  title: string
  body: string
  /** Game day the notification was created on. */
  day: number
  read: boolean
}

export const NOTI_MAX = 40
export const NOTI_KEEP_READ = 20

export function makeNoti(n: Omit<Noti, 'read'>, existing: readonly Noti[]): Noti | null {
  if (existing.some((e) => e.key === n.key)) return null
  return { ...n, read: false }
}

/** Newest first, capped: unread are always kept, the oldest read ones drop. */
export function pushNoti(list: readonly Noti[], n: Noti): Noti[] {
  const next = [n, ...list]
  if (next.length <= NOTI_MAX) return next
  let toDrop = next.length - NOTI_MAX
  const out = [...next]
  for (let i = out.length - 1; i >= 0 && toDrop > 0; i--) {
    if (out[i]?.read) { out.splice(i, 1); toDrop-- }
  }
  return out.slice(0, NOTI_MAX)
}

export function unreadCount(list: readonly Noti[]): number {
  return list.reduce((a, n) => a + (n.read ? 0 : 1), 0)
}

export function markRead(list: readonly Noti[], id?: string): Noti[] {
  return id === undefined ? list.map((n) => (n.read ? n : { ...n, read: true })) : list.map((n) => (n.id === id && !n.read ? { ...n, read: true } : n))
}

/** Read entries are pruned on load so a long save does not grow forever. */
export function pruneRead(list: readonly Noti[]): Noti[] {
  const read = list.filter((n) => n.read)
  if (read.length <= NOTI_KEEP_READ) return [...list]
  const drop = new Set(read.slice(NOTI_KEEP_READ).map((n) => n.id))
  return list.filter((n) => !drop.has(n.id))
}

export function notiId(day: number, seq: number): string {
  return `n${day}-${seq}`
}
