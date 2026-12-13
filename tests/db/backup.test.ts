import { describe, expect, it, vi } from 'vitest'
import { existingKeys, readAllForBackup, writeRestore } from '../../src/db/backup'
import { imagePath, makeBackup, planRestore } from '../../src/db/backupFile'
import type { NovelDb } from '../../src/db/schema'
import { addCard } from '../../src/db/cards'
import { DEFAULT_AI } from '../../src/core/ai/chat'
import { freshDb } from './fresh'
import { dm, friend, image, usage, wholeBook } from './backupRows'

async function fill(db: NovelDb) {
  const b = wholeBook('b1')
  await db.books.add(b.book)
  await db.chapters.add(b.chapter)
  await db.characters.add(b.narrator)
  await db.messages.add(b.message)
  await db.friends.add(friend('f1'))
  await db.dms.add(dm('f1', 10, '在吗'))
  await db.usage.add(usage(20, 'b1-c1'))
  await db.images.add(image('b1', 0, [7, 7, 7]))
}

/** 备份里的图片，像从 zip 里读出来的一样（计划 12） */
const filesOf = async (tables: Awaited<ReturnType<typeof readAllForBackup>>) =>
  new Map(await Promise.all(tables.images.map(async (i) => [imagePath(i.bookId, i.no), new Uint8Array(await i.data.arrayBuffer())] as const)))

/** 去掉自动编号，方便比较 */
const noIds = <T extends { id: number }>(rows: T[]) => rows.map(({ id: _id, ...rest }) => rest)

describe('备份和恢复的读写（计划 10）', () => {
  it('readAllForBackup 读出七张表、插图和头像，不读设置（银行卡的 Key 不进备份）', async () => {
    const db = freshDb()
    await fill(db)
    await addCard(db, { ...DEFAULT_AI, apiKey: 'sk-secret' }, 0)
    const tables = await readAllForBackup(db)
    expect(Object.keys(tables).sort()).toEqual(['avatars', 'books', 'chapters', 'characters', 'dms', 'friends', 'images', 'messages', 'usage'])
    expect(tables.books.map((b) => b.id)).toEqual(['b1'])
    expect(tables.messages).toHaveLength(1)
    expect(JSON.stringify(tables)).not.toContain('sk-secret')
  })

  it('备份、清空、恢复一圈：数据和原来一样（自动编号除外）', async () => {
    const from = freshDb()
    await fill(from)
    const before = await readAllForBackup(from)
    const file = makeBackup(before, '1.0.7', 1)

    const to = freshDb()
    await writeRestore(to, planRestore(JSON.parse(JSON.stringify(file)), await existingKeys(to), await filesOf(before)))
    const after = await readAllForBackup(to)
    expect(after.images.map(({ data: _d, ...meta }) => meta)).toEqual(before.images.map(({ data: _d, ...meta }) => meta))
    expect([...new Uint8Array(await after.images[0]!.data.arrayBuffer())]).toEqual([7, 7, 7])
    expect(after.books).toEqual(before.books)
    expect(after.chapters).toEqual(before.chapters)
    expect(after.characters).toEqual(before.characters)
    expect(after.friends).toEqual(before.friends)
    expect(noIds(after.messages)).toEqual(noIds(before.messages))
    expect(noIds(after.dms)).toEqual(noIds(before.dms))
    expect(noIds(after.usage)).toEqual(noIds(before.usage))
  })

  it('恢复到已经有这些数据的库上：existingKeys 认出来，什么都不重复', async () => {
    const db = freshDb()
    await fill(db)
    const file = makeBackup(await readAllForBackup(db), '1.0.7', 1)
    const keys = await existingKeys(db)
    expect([...keys.books]).toEqual(['b1'])
    expect([...keys.friends]).toEqual(['f1'])
    const plan = planRestore(file, keys)
    expect(plan.newBooks).toBe(0)
    expect(plan.hasOthers).toBe(false)
    await writeRestore(db, plan)
    expect(await db.messages.count()).toBe(1)
    expect(await db.dms.count()).toBe(1)
    expect(await db.usage.count()).toBe(1)
  })

  it('恢复的消息重新编号，不和手机上已有的消息撞号', async () => {
    const from = freshDb()
    await fill(from)
    const file = makeBackup(await readAllForBackup(from), '1.0.7', 1)
    const to = freshDb()
    const other = wholeBook('b2')
    await to.books.add(other.book)
    await to.chapters.add(other.chapter)
    await to.messages.add({ ...other.message, id: 1 })
    await writeRestore(to, planRestore(file, await existingKeys(to)))
    const ids = (await to.messages.toArray()).map((m) => m.id)
    expect(new Set(ids).size).toBe(2)
  })

  it('写到一半出错：一条都不写', async () => {
    const from = freshDb()
    await fill(from)
    const plan = planRestore(makeBackup(await readAllForBackup(from), '1.0.7', 1), await existingKeys(freshDb()))
    const to = freshDb()
    vi.spyOn(to.usage, 'bulkAdd').mockRejectedValue(new Error('坏了'))
    await expect(writeRestore(to, plan)).rejects.toThrow('坏了')
    expect(await to.books.count()).toBe(0)
    expect(await to.messages.count()).toBe(0)
    expect(await to.friends.count()).toBe(0)
  })
})
