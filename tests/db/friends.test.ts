import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import { addDm, addFriend, dmsOf, lastDms, listFriends, removeFriend } from '../../src/db/friends'
import { NovelDb } from '../../src/db/schema'
import { ensureIntroAt, getSettings } from '../../src/db/settings'
import { DEFAULT_AI } from '../../src/core/ai/chat'
import { freshDb } from './fresh'

const draft = (name: string, addedAt: number) => ({ name, wxid: 'wxid_aaaaaaaaaaaaaa', avatar: 3, addedAt })

describe('数据库第 3 版：朋友和私聊（计划 8）', () => {
  it('从第 2 版升级：旧数据都在，多了两张空表', async () => {
    const name = `test-${crypto.randomUUID()}`
    const v2 = new Dexie(name)
    v2.version(1).stores({
      books: 'id, lastReadAt',
      chapters: 'id, bookId, [bookId+index]',
      characters: 'id, bookId',
      messages: '++id, bookId, [chapterId+seq+sub]',
      settings: 'id',
    })
    v2.version(2).stores({ usage: '++id, at' })
    await v2.table('books').put({ id: 'b1', title: '书' })
    await v2.table('usage').add({ at: 1, total: 5 })
    await v2.table('settings').put({ id: 'app', ai: DEFAULT_AI, sendSpeed: 'fast', usageTokens: 99 })
    v2.close()

    const db = new NovelDb(name)
    expect(await db.books.get('b1')).toMatchObject({ title: '书' })
    expect(await db.usage.count()).toBe(1)
    expect(await getSettings(db)).toMatchObject({ sendSpeed: 'fast', usageTokens: 99 })
    expect((await getSettings(db)).introAt).toBeUndefined()
    expect(await db.friends.count()).toBe(0)
    expect(await db.dms.count()).toBe(0)
  })

  it('加朋友：给一个新 id，按加的时间列出来', async () => {
    const db = freshDb()
    const b = await addFriend(db, draft('小周', 200))
    const a = await addFriend(db, draft('阿杰', 100))
    expect(b.id).not.toBe(a.id)
    expect(b).toMatchObject({ name: '小周', wxid: 'wxid_aaaaaaaaaaaaaa', avatar: 3, addedAt: 200 })
    expect((await listFriends(db)).map((f) => f.name)).toEqual(['阿杰', '小周'])
  })

  it('私聊：按时间读出来，同一毫秒按发的先后；每个私聊的最后一条', async () => {
    const db = freshDb()
    await addDm(db, 'f1', '老地方', 300)
    await addDm(db, 'f1', '周末打球吗', 100)
    await addDm(db, 'f1', '到了说一声', 300)
    await addDm(db, 'team', '收到', 50)
    expect((await dmsOf(db, 'f1')).map((m) => m.text)).toEqual(['周末打球吗', '老地方', '到了说一声'])
    const last = await lastDms(db)
    expect([...last.keys()].sort()).toEqual(['f1', 'team'])
    expect(last.get('f1')?.text).toBe('到了说一声')
    expect(last.get('team')?.text).toBe('收到')
  })

  it('删朋友：连他的私聊一起删，别人的不动', async () => {
    const db = freshDb()
    const a = await addFriend(db, draft('阿杰', 100))
    const b = await addFriend(db, draft('小周', 200))
    await addDm(db, a.id, '你好', 300)
    await addDm(db, b.id, '在吗', 400)
    await addDm(db, 'team', '收到', 500)
    await removeFriend(db, a.id)
    expect((await listFriends(db)).map((f) => f.name)).toEqual(['小周'])
    expect(await dmsOf(db, a.id)).toEqual([])
    expect(await db.dms.count()).toBe(2)
  })

  it('微信团队说明的时间：没有才写，以后不变', async () => {
    const db = freshDb()
    expect(await ensureIntroAt(db, 1000)).toBe(1000)
    expect(await ensureIntroAt(db, 2000)).toBe(1000)
    expect((await getSettings(db)).introAt).toBe(1000)
  })
})
