import { describe, expect, it } from 'vitest'
import { messagesOf } from '../../src/db/queries'
import { fillBatch, setup, shown, THREE } from './readerHelpers'

/** 开头（"书名"）+ 三章 */
const WITH_PREFACE = `书名\n${THREE}`

describe('Reader：打字跳章', () => {
  it('跳到还没进群的章节：你这条就是书签，放在那一章最前面，只有这一条；生成好的马上全部发出来', async () => {
    const { db, bookId, chapters, queue, reader, settle, wait } = await setup(THREE)
    const id = chapters[2]!.id
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。'])
    await reader.open(bookId)
    await wait(1000)
    expect(await reader.send('@所有人 从第3章开始')).toBe(id)
    expect((await db.books.get(bookId))!.activeChapterId).toBe(id)
    expect(queue.requests).toEqual([id])
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '【第三章 晴】', '我:@所有人 从第3章开始 …'])
    expect((await messagesOf(db, id))[0]).toMatchObject({ seq: -1, sub: 1, kind: 'mine' })

    await fillBatch(db, id, 0, ['天晴了。'])
    queue.batchDone(bookId, id)
    await settle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '【第三章 晴】', '我:@所有人 从第3章开始', '天晴了。'])
  })

  it('跳到正在发的那一章：你这条照常发在最底，不换章，返回这一章的 id（界面滚过去）', async () => {
    const { db, bookId, chapters, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '雨停了。'])
    await reader.open(bookId)
    await wait(1000)
    expect(await reader.send('@所有人 第一章')).toBe(chapters[0]!.id)
    expect((await db.books.get(bookId))!.activeChapterId).toBe(chapters[0]!.id)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '我:@所有人 第一章'])
  })

  it('跳回已经进群、没发完的章节：你这条留在原来那一章最底，照章节列表的规则换章', async () => {
    const { db, bookId, chapters, clock, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '雨停了。'])
    await reader.open(bookId)
    await wait(1000)
    await reader.jumpTo(chapters[2]!.id)
    expect(await reader.send('@所有人 1')).toBe(chapters[0]!.id)
    expect((await db.books.get(bookId))!.activeChapterId).toBe(chapters[0]!.id)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。']) // 第三章排在后面，先不显示
    expect(clock.waits).toEqual([1000])
    expect((await messagesOf(db, chapters[2]!.id)).map((m) => m.text)).toEqual(['@所有人 从第三章开始', '@所有人 1'])
  })

  it('第几章按章节列表的顺序数，"开头"不算', async () => {
    const { db, bookId, chapters, reader, settle } = await setup(WITH_PREFACE)
    expect(chapters.map((c) => c.title)).toEqual(['开头', '第一章 夜', '第二章 雨', '第三章 晴'])
    await fillBatch(db, chapters[2]!.id, 0, ['下雨了。'])
    await reader.open(bookId)
    expect(await reader.send('@所有人 2')).toBe(chapters[2]!.id)
    await settle()
    expect(shown(reader)).toEqual(['【第二章 雨】', '我:@所有人 2', '下雨了。'])
  })

  it('没有这一章、没填数字：当感言留下，小助手回一句，不跳；感言返回 null', async () => {
    const { db, bookId, chapters, queue, reader } = await setup(WITH_PREFACE)
    await reader.open(bookId)
    expect(await reader.send('@所有人 第4章')).toBeNull()
    expect(await reader.send('@所有人 0')).toBeNull()
    expect(await reader.send('@所有人 从第章开始')).toBeNull()
    expect(await reader.send('好看')).toBeNull()
    expect((await db.books.get(bookId))!.activeChapterId).toBe(chapters[1]!.id)
    expect(queue.requests).toEqual([])
    expect(shown(reader)).toEqual([
      '【第一章 夜】',
      '我:@所有人 第4章',
      '回:没有第 4 章，这本书一共 3 章',
      '我:@所有人 0',
      '回:没有第 0 章，这本书一共 3 章',
      '我:@所有人 从第章开始',
      '回:填上第几章再发',
      '我:好看',
    ])
  })

  it('停着的时候跳到没进群的章节：那一章照样马上显示，之后还是停着', async () => {
    const { db, bookId, chapters, queue, reader, settle } = await setup(THREE)
    await fillBatch(db, chapters[2]!.id, 0, ['天晴了。', '走吧。'])
    await reader.open(bookId)
    await reader.send('@所有人 停')
    expect(await reader.send('@所有人 三')).toBe(chapters[2]!.id)
    await settle()
    expect(shown(reader).slice(3)).toEqual(['【第三章 晴】', '我:@所有人 三', '天晴了。', '走吧。'])
    expect(reader.paused).toBe(true)
    expect(queue.requests).toEqual([])
  })
})
