import { describe, expect, it } from 'vitest'
import { chaptersOf } from '../../src/db/queries'
import type { NovelDb } from '../../src/db/schema'
import { importBook } from '../../src/engine/books'
import { bookSummaries } from '../../src/engine/library'
import { fileOf, freshDb } from './helpers'
import { fillBatch, THREE } from './readerHelpers'

const add = (db: NovelDb, name: string, at: number) => importBook(db, fileOf(`${name}.txt`, THREE), name, { now: () => at, random: () => 0.5 })

/** 第 index 章发出了前 count 条 */
async function sent(db: NovelDb, bookId: string, index: number, count: number) {
  const chapter = (await chaptersOf(db, bookId))[index]!
  await db.chapters.update(chapter.id, { sentCount: count })
  return chapter
}

describe('bookSummaries', () => {
  it('最近读的在前面；刚导入的群：最后一条是空的，成员只有小助手，人数 2', async () => {
    const db = freshDb()
    const old = await add(db, '旧群', 1000)
    const fresh = await add(db, '新群', 2000)
    const list = await bookSummaries(db)
    expect(list.map((b) => b.id)).toEqual([fresh, old])
    expect(list[0]).toMatchObject({ groupName: '新群', preview: '', memberCount: 2, lastReadAt: 2000 })
    expect(list[0]!.members.map((c) => c.name)).toEqual(['小助手'])
  })

  it('最后一条是已经发出的最后一条：人物的带名字，旁白是"小助手："，括号消息带括号', async () => {
    const db = freshDb()
    const id = await add(db, '群', 1000)
    const [first] = await chaptersOf(db, id)
    await fillBatch(db, first!.id, 0, ['夜深了。', '林晚：走吧。', '陈默：好。'])
    await sent(db, id, 0, 2)
    expect((await bookSummaries(db))[0]!.preview).toBe('林晚：走吧。')
    await sent(db, id, 0, 1)
    expect((await bookSummaries(db))[0]!.preview).toBe('小助手：夜深了。')
    const lin = (await db.characters.where('bookId').equals(id).toArray()).find((c) => c.name === '林晚')!
    await db.messages.add({ bookId: id, chapterId: first!.id, seq: 3, sub: 0, unitIds: [9], kind: 'action', text: '笑了笑。', speakerId: lin.id } as never)
    await sent(db, id, 0, 4)
    expect((await bookSummaries(db))[0]!.preview).toBe('林晚：（笑了笑）')
  })

  it('你发的不带名字；某人带"某人："；换场景的行不算', async () => {
    const db = freshDb()
    const id = await add(db, '群', 1000)
    const [first] = await chaptersOf(db, id)
    await fillBatch(db, first!.id, 0, ['夜深了。', '★　★　★'])
    await sent(db, id, 0, 2)
    expect((await bookSummaries(db))[0]!.preview).toBe('小助手：夜深了。')
    await db.messages.add({ bookId: id, chapterId: first!.id, seq: 1, sub: 1, unitIds: [], kind: 'mine', text: '继续', speakerId: null } as never)
    await sent(db, id, 0, 3)
    expect((await bookSummaries(db))[0]!.preview).toBe('继续')
    await db.messages.add({ bookId: id, chapterId: first!.id, seq: 5, sub: 0, unitIds: [8], kind: 'dialogue', text: '谁？', speakerId: null } as never)
    await sent(db, id, 0, 4)
    expect((await bookSummaries(db))[0]!.preview).toBe('某人：谁？')
  })

  it('插图写成"小助手：[图片]"（计划 12）', async () => {
    const db = freshDb()
    const id = await add(db, '群', 1000)
    const [first] = await chaptersOf(db, id)
    const [narrator] = await db.characters.where('bookId').equals(id).toArray()
    await db.messages.add({ bookId: id, chapterId: first!.id, seq: 0, sub: 0, unitIds: [2], kind: 'image', text: '', speakerId: narrator!.id, imageNo: 0 } as never)
    await sent(db, id, 0, 1)
    expect((await bookSummaries(db))[0]!.preview).toBe('小助手：[图片]')
  })

  it('成员只算读到过的人物；排在正在发的那一章后面的章节不算', async () => {
    const db = freshDb()
    const id = await add(db, '群', 1000)
    const chapters = await chaptersOf(db, id)
    await fillBatch(db, chapters[0]!.id, 0, ['林晚：一。', '陈默：二。'])
    await fillBatch(db, chapters[2]!.id, 0, ['陈默：三。'])
    await sent(db, id, 0, 2)
    await sent(db, id, 2, 1) // 跳过章以后又跳回来：第三章进过群，但正在发第一章
    const chen = (await db.characters.where('bookId').equals(id).toArray()).find((c) => c.name === '陈默')!
    await db.characters.update(chen.id, { seen: true })
    const [summary] = await bookSummaries(db)
    expect(summary!.members.map((c) => c.name)).toEqual(['小助手', '陈默'])
    expect(summary!.memberCount).toBe(3)
    expect(summary!.preview).toBe('陈默：二。')
  })
})
