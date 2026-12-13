import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import { listAvatars, setAvatar, usePrevAvatar } from '../../src/db/avatars'
import { NovelDb } from '../../src/db/schema'
import { freshDb } from './fresh'

const jpeg = (n: number) => new Blob([new Uint8Array([n])], { type: 'image/jpeg' })
const byte = async (b: Blob | null | undefined) => (b ? new Uint8Array(await b.arrayBuffer())[0] : b)

describe('数据库第 6 版：头像表（换头像）', () => {
  it('从第 5 版升级：旧数据都在，多了一张空的头像表', async () => {
    const name = `test-${crypto.randomUUID()}`
    const v5 = new Dexie(name)
    v5.version(1).stores({ books: 'id, lastReadAt', chapters: 'id, bookId, [bookId+index]', characters: 'id, bookId', messages: '++id, bookId, [chapterId+seq+sub]', settings: 'id' })
    v5.version(2).stores({ usage: '++id, at' })
    v5.version(3).stores({ friends: 'id, addedAt', dms: '++id, [chatId+at]' })
    v5.version(4).stores({})
    v5.version(5).stores({ images: '[bookId+no], bookId' })
    await v5.table('books').put({ id: 'b1', title: '书' })
    v5.close()

    const db = new NovelDb(name)
    expect(await db.books.get('b1')).toMatchObject({ title: '书' })
    expect(await db.avatars.count()).toBe(0)
    db.close()
  })
})

describe('setAvatar / usePrevAvatar', () => {
  it('第一次换：上一张是默认头像（null）', async () => {
    const db = freshDb()
    const row = await setAvatar(db, 'c1', 'b1', jpeg(1))
    expect(row).toMatchObject({ id: 'c1', bookId: 'b1', prev: null })
    expect(await byte((await db.avatars.get('c1'))!.image)).toBe(1)
  })

  it('换第二张：上一张是第一张', async () => {
    const db = freshDb()
    await setAvatar(db, 'me', '', jpeg(1))
    await setAvatar(db, 'me', '', jpeg(2))
    const row = (await db.avatars.get('me'))!
    expect([await byte(row.image), await byte(row.prev)]).toEqual([2, 1])
  })

  it('使用上一张：正在用的和上一张对调，再用一次又换回来', async () => {
    const db = freshDb()
    await setAvatar(db, 'c1', 'b1', jpeg(1))
    let row = (await usePrevAvatar(db, 'c1'))!
    expect(row.image).toBeNull()
    expect(await byte(row.prev)).toBe(1)
    row = (await usePrevAvatar(db, 'c1'))!
    expect([await byte(row.image), row.prev]).toEqual([1, null])
    expect(row.bookId).toBe('b1')
  })

  it('换回默认头像以后再换一张：上一张是默认头像', async () => {
    const db = freshDb()
    await setAvatar(db, 'c1', 'b1', jpeg(1))
    await usePrevAvatar(db, 'c1')
    await setAvatar(db, 'c1', 'b1', jpeg(3))
    const row = (await db.avatars.get('c1'))!
    expect([await byte(row.image), row.prev]).toEqual([3, null])
  })

  it('没换过：没有上一张，什么都不做', async () => {
    const db = freshDb()
    expect(await usePrevAvatar(db, 'c1')).toBeUndefined()
    expect(await listAvatars(db)).toEqual([])
  })
})
