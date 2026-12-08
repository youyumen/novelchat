import { describe, expect, it } from 'vitest'
import { messagesOf } from '../../src/db/queries'
import { fillBatch, setup, shown, THREE } from './readerHelpers'

describe('Reader：跳章', () => {
  it('跳到还没进群的章节：发一条书签，从这一章开始生成，生成好的马上全部发出来', async () => {
    const { db, bookId, chapters, queue, reader, settle, wait } = await setup(THREE)
    const id = chapters[2]!.id
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。'])
    await reader.open(bookId)
    await wait(1000)
    await reader.jumpTo(id)
    expect((await db.books.get(bookId))!.activeChapterId).toBe(id)
    expect(queue.requests).toEqual([id])
    expect(queue.refreshes).toBe(2) // 第一章发完换到第二章一次，跳章一次
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '【第三章 晴】', '我:@所有人 从第三章开始 …'])
    expect((await messagesOf(db, id))[0]).toMatchObject({ seq: -1, sub: 1, kind: 'mine' })

    await fillBatch(db, id, 0, ['天晴了。', '陈默：走吧'])
    queue.batchDone(bookId, id)
    await settle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '【第三章 晴】', '我:@所有人 从第三章开始', '天晴了。', '+陈默', '走吧'])
    expect(reader.chapterList().map((c) => c.inGroup)).toEqual([true, false, true])
  })

  it('跳到的章节已经生成好了：马上全部发出来，不用再要', async () => {
    const { db, bookId, chapters, queue, reader, settle } = await setup(THREE)
    await fillBatch(db, chapters[1]!.id, 0, ['下雨了。'])
    await reader.open(bookId)
    await reader.jumpTo(chapters[1]!.id)
    await settle()
    expect(shown(reader)).toEqual(['【第二章 雨】', '我:@所有人 从第二章开始', '下雨了。'])
    expect(queue.requests).toEqual([])
  })

  it('跳走以后，原来那一章的转圈、感叹号去掉', async () => {
    const { db, bookId, chapters, queue, reader } = await setup(THREE)
    const first = chapters[0]!.id
    await reader.open(bookId)
    await reader.send('@所有人 继续')
    await reader.jumpTo(chapters[2]!.id)
    expect((await messagesOf(db, first))[0]!.sendState).toBeUndefined()
    queue.finish(first, { ok: false, error: { kind: 'network' } }) // 原来那一章的请求后来失败了，也不管
    await reader.settled()
    expect((await messagesOf(db, first))[0]!.sendState).toBeUndefined()
  })

  it('跳回已经进群、没发完的章节：从那里接着按速度发，排在它后面的章节先不显示', async () => {
    const { db, bookId, chapters, clock, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '雨停了。'])
    await reader.open(bookId)
    await wait(1000)
    await reader.jumpTo(chapters[2]!.id)
    await reader.jumpTo(chapters[0]!.id)
    expect((await db.books.get(bookId))!.activeChapterId).toBe(chapters[0]!.id)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。'])
    expect(clock.waits).toEqual([1000])
  })

  it('跳到已经发完的章节：不用改，界面直接滚过去', async () => {
    const { db, bookId, chapters, queue, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。'])
    await reader.open(bookId)
    await wait(1000)
    await reader.jumpTo(chapters[0]!.id)
    expect((await db.books.get(bookId))!.activeChapterId).toBe(chapters[1]!.id)
    expect(queue.refreshes).toBe(1)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。'])
  })

  it('跳到已经发完、排在正在发的那一章后面的章节：从它往后第一个没发完的章节接着发', async () => {
    const { db, bookId, chapters, reader } = await setup(THREE)
    await fillBatch(db, chapters[1]!.id, 0, ['下雨了。'])
    await db.chapters.update(chapters[1]!.id, { sentCount: 1 }) // 以前跳到过第二章，读完了
    await reader.open(bookId)
    await reader.jumpTo(chapters[1]!.id)
    expect((await db.books.get(bookId))!.activeChapterId).toBe(chapters[2]!.id)
    expect(shown(reader)).toEqual(['【第二章 雨】', '下雨了。'])
  })
})
