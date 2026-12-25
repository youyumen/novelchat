import { describe, expect, it } from 'vitest'
import { messagesOf } from '../../src/db/queries'
import { DEFAULT_SPEED, INSTANT } from '../../src/core/read/speed'
import { saveSendSpeed } from '../../src/db/settings'
import { fillBatch, setup, shown, THREE } from './readerHelpers'

/** "立刻"速度，第一章、第二章都生成好了，打开就全部发出来 */
async function allSent() {
  const s = await setup(THREE)
  await saveSendSpeed(s.db, INSTANT)
  await fillBatch(s.db, s.chapters[0]!.id, 0, ['夜深了。', '林晚：你好', '陈默：嗯'])
  await fillBatch(s.db, s.chapters[1]!.id, 0, ['下雨了。', '林晚：走吧'])
  await s.reader.open(s.bookId)
  await s.settle()
  const first = await messagesOf(s.db, s.chapters[0]!.id)
  const second = await messagesOf(s.db, s.chapters[1]!.id)
  return { ...s, first, second }
}

describe('Reader：群成员', () => {
  it('人物的消息在屏幕上出现过才算进群成员；旁白一直在', async () => {
    const { db, reader, first } = await allSent()
    expect(shown(reader)).toContain('+林晚')
    expect(reader.members().map((c) => c.name)).toEqual(['小助手'])
    await reader.markSeen([first[1]!.speakerId, null])
    expect(reader.members().map((c) => c.name)).toEqual(['小助手', '林晚'])
    expect((await db.characters.get(first[1]!.speakerId!))!.seen).toBe(true)
  })
})

describe('Reader：阅读位置、新消息', () => {
  it('还没读过：从第一章开头算新消息，点一下跳到第一章最后一条', async () => {
    const { reader, first } = await allSent()
    expect(reader.positionMessageId()).toBeNull()
    expect(reader.unread()).toEqual({ count: 3, lastId: first[2]!.id })
  })

  it('记下读到的那条；只算这一章后面的，这一章读完了算下一章', async () => {
    const { db, bookId, chapters, reader, first, second } = await allSent()
    await reader.savePosition(first[1]!.id)
    expect((await db.books.get(bookId))!.readPosition).toEqual({ chapterId: chapters[0]!.id, unitId: 2 })
    expect(reader.positionMessageId()).toBe(first[1]!.id)
    expect(reader.unread()).toEqual({ count: 1, lastId: first[2]!.id })
    await reader.savePosition(first[2]!.id)
    expect(reader.unread()).toEqual({ count: 2, lastId: second[1]!.id })
    expect(reader.chapterList().map((c) => c.current)).toEqual([true, false, false])
  })

  it('一段拆成了好几条：读到第几条就记第几条，只往后走；关掉再打开还停在那一条', async () => {
    const { db, bookId, chapters, reader, first, settle } = await allSent()
    for (const m of first) await db.messages.update(m.id, { unitIds: [1] }) // 三条都是同一段里的
    await reader.close()
    await reader.open(bookId)
    await settle()
    await reader.savePosition(first[0]!.id)
    expect((await db.books.get(bookId))!.readPosition).toEqual({ chapterId: chapters[0]!.id, unitId: 1, nth: 0 })
    expect(reader.unread()).toEqual({ count: 2, lastId: first[2]!.id })
    await reader.savePosition(first[1]!.id)
    await reader.savePosition(first[0]!.id) // 往回翻不改
    expect(reader.positionMessageId()).toBe(first[1]!.id)
    await reader.close()
    await reader.open(bookId)
    await settle()
    expect(reader.positionMessageId()).toBe(first[1]!.id)
    await reader.savePosition(first[2]!.id)
    expect((await db.books.get(bookId))!.readPosition).toEqual({ chapterId: chapters[0]!.id, unitId: 1 })
    await reader.savePosition(first[1]!.id)
    expect(reader.positionMessageId()).toBe(first[2]!.id)
  })

  it('读到的是你发的消息：记它前面那条的位置；前面没有就记这一章开头', async () => {
    const { db, bookId, chapters, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '雨停了。'])
    await reader.open(bookId)
    await reader.send('开始')
    await wait(1000)
    await reader.send('好看')
    const [start, , nice] = await messagesOf(db, chapters[0]!.id)
    await reader.savePosition(start!.id)
    expect((await db.books.get(bookId))!.readPosition).toEqual({ chapterId: chapters[0]!.id, unitId: 0 })
    await reader.savePosition(nice!.id)
    expect((await db.books.get(bookId))!.readPosition).toEqual({ chapterId: chapters[0]!.id, unitId: 1 })
  })

  it('往回翻不改阅读位置：只往后走；章节列表里读过的章节是绿的', async () => {
    const { db, bookId, chapters, reader, first, second } = await allSent()
    await reader.savePosition(first[2]!.id)
    await reader.savePosition(first[0]!.id)
    expect((await db.books.get(bookId))!.readPosition).toEqual({ chapterId: chapters[0]!.id, unitId: 3 })
    expect(reader.positionMessageId()).toBe(first[2]!.id)
    await reader.savePosition(second[0]!.id)
    await reader.savePosition(first[1]!.id) // 回头看上一章
    expect((await db.books.get(bookId))!.readPosition).toEqual({ chapterId: chapters[1]!.id, unitId: 1 })
    expect(reader.chapterList().map((c) => [c.current, c.read])).toEqual([[false, true], [true, true], [false, false]])
  })

  it('不认识的消息不记；读到的章节现在不显示（跳回前面了）时，阅读位置跟到跳去的那一章', async () => {
    const { db, bookId, chapters, reader, first, second } = await allSent()
    await reader.savePosition(99_999)
    expect((await db.books.get(bookId))!.readPosition).toBeNull()
    await reader.savePosition(second[0]!.id)
    await saveSendSpeed(db, DEFAULT_SPEED) // 跳回去以后按速度慢慢发，不马上发完
    await db.chapters.update(chapters[0]!.id, { sentCount: 2 }) // 假装第一章没发完，跳回去
    await reader.close()
    await reader.open(bookId)
    await reader.jumpTo(chapters[0]!.id)
    expect((await db.books.get(bookId))!.readPosition).toEqual({ chapterId: chapters[0]!.id, unitId: 0 })
    expect(reader.positionMessageId()).toBe(first[0]!.id)
    expect(reader.unread()).toEqual({ count: 1, lastId: first[1]!.id })
    expect(reader.chapterList().map((c) => c.current)).toEqual([true, false, false])
    // 第二章读过，跳回来以后还是绿的
    expect((await db.books.get(bookId))!.farthestChapterId).toBe(chapters[1]!.id)
    expect(reader.chapterList().map((c) => c.read)).toEqual([true, true, false])
  })

  it('跳回还没进群的章节：阅读位置跟到它的书签', async () => {
    const { db, bookId, chapters, reader, settle } = await setup(THREE)
    await fillBatch(db, chapters[2]!.id, 0, ['天晴了。', '陈默：走吧'])
    await reader.open(bookId)
    await reader.jumpTo(chapters[2]!.id)
    await settle()
    const third = await messagesOf(db, chapters[2]!.id)
    await reader.savePosition(third[third.length - 1]!.id)
    expect((await db.books.get(bookId))!.readPosition).toMatchObject({ chapterId: chapters[2]!.id })

    await reader.jumpTo(chapters[0]!.id) // 第一章还没进群，跳回去
    const bookmark = (await messagesOf(db, chapters[0]!.id))[0]!
    expect(bookmark.kind).toBe('mine')
    expect((await db.books.get(bookId))!.readPosition).toEqual({ chapterId: chapters[0]!.id, unitId: 0 })
    expect(reader.positionMessageId()).toBe(bookmark.id)
    expect(reader.unread()).toEqual({ count: 0, lastId: null })
    expect(reader.chapterList().map((c) => c.current)).toEqual([true, false, false])
    expect(reader.chapterList().map((c) => c.read)).toEqual([true, false, true])
  })

  it('往后跳、或者跳到已经发完的前面的章节：阅读位置不动', async () => {
    const { db, bookId, chapters, reader, first } = await allSent()
    await reader.savePosition(first[1]!.id)
    const position = { chapterId: chapters[0]!.id, unitId: 2 }
    await reader.jumpTo(chapters[0]!.id) // 已经发完的前面的章节
    expect((await db.books.get(bookId))!.readPosition).toEqual(position)
    await reader.jumpTo(chapters[2]!.id) // 往后跳到还没进群的章节
    expect((await db.books.get(bookId))!.activeChapterId).toBe(chapters[2]!.id)
    expect((await db.books.get(bookId))!.readPosition).toEqual(position)
    expect(reader.positionMessageId()).toBe(first[1]!.id)
  })
})
