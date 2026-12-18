import { markRead, makeNoti, notiId, pushNoti, pruneRead, unreadCount, NOTI_MAX, type Noti } from '../src/core/notifications'

const n = (key: string, read = false, day = 1): Noti => ({ id: notiId(day, Math.random()), key, kind: 'stock', tone: 'warn', title: key, body: '', day, read })

describe('notification inbox', () => {
  it('never adds the same alert twice', () => {
    const list = [n('ayam_pop:sajian:empty')]
    expect(makeNoti({ id: 'x', key: 'ayam_pop:sajian:empty', kind: 'stock', tone: 'warn', title: 't', body: '', day: 2 }, list)).toBeNull()
    expect(makeNoti({ id: 'y', key: 'soto:sajian:low', kind: 'stock', tone: 'warn', title: 't', body: '', day: 2 }, list)).not.toBeNull()
  })
  it('a read notification does not count as unread again', () => {
    let list = pushNoti([], n('a'))
    list = pushNoti(list, n('b'))
    expect(unreadCount(list)).toBe(2)
    list = markRead(list, list[0]!.id)
    expect(unreadCount(list)).toBe(1)
    list = markRead(list)
    expect(unreadCount(list)).toBe(0)
    expect(markRead(list)).toEqual(list)
  })
  it('caps the list but keeps unread entries', () => {
    let list: Noti[] = []
    for (let i = 0; i < NOTI_MAX; i++) list = pushNoti(list, n('k' + i, i > 5))
    expect(list.length).toBe(NOTI_MAX)
    list = pushNoti(list, n('newest'))
    expect(list.length).toBe(NOTI_MAX)
    expect(list[0]!.key).toBe('newest')
    expect(list.some((x) => x.key === 'k5')).toBe(true) // unread survived
    expect(list.some((x) => x.key === 'k6')).toBe(false) // oldest read dropped
  })
  it('prunes old read entries on load', () => {
    // The list is newest first, so r29 is the newest read entry.
    const list: Noti[] = [n('unread', false)]
    for (let i = 29; i >= 0; i--) list.push(n('r' + i, true))
    const pruned = pruneRead(list)
    expect(pruned.filter((x) => x.read).length).toBe(20)
    expect(pruned.some((x) => x.key === 'unread')).toBe(true)
    expect(pruned.some((x) => x.key === 'r29')).toBe(true)
    expect(pruned.some((x) => x.key === 'r0')).toBe(false)
  })
})
