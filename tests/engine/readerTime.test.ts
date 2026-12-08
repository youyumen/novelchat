import { describe, expect, it } from 'vitest'
import { HOUR } from '../../src/core/read/fakeTime'
import type { Reader } from '../../src/engine/reader'
import { fillBatch, IMPORTED_AT, setup, shown, THREE } from './readerHelpers'

/** 聊天记录里每个分隔条的时间 */
const dividerTimes = (reader: Reader) => reader.timeline().flatMap((i) => (i.type === 'divider' ? [i.time] : []))

describe('Reader：分隔条的时间', () => {
  it('是这一章第一条消息发进群的真实时间，存进数据库；下一章有自己的时间；以后再打开也不变', async () => {
    const { db, bookId, chapters, clock, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '雨停了。'])
    await fillBatch(db, chapters[1]!.id, 0, ['天亮了。'])
    await reader.open(bookId)
    await wait(1000)
    const first = clock.now()
    expect(dividerTimes(reader)).toEqual([first])
    await wait(1000) // 同一章的第二条不改时间
    expect(dividerTimes(reader)).toEqual([first])
    await wait(1000) // 第二章第一条
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '雨停了。', '【第二章 雨】', '天亮了。'])
    expect(dividerTimes(reader)).toEqual([first, first + 2000])
    expect((await db.chapters.get(chapters[0]!.id))!.sentAt).toBe(first)
    expect((await db.chapters.get(chapters[1]!.id))!.sentAt).toBe(first + 2000)
    await wait(30 * HOUR)
    await reader.open(bookId)
    expect(dividerTimes(reader)).toEqual([first, first + 2000])
  })

  it('跳到还没进群的章节：书签是这一章的第一条，时间是跳过去的时候', async () => {
    const { db, bookId, chapters, clock, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。'])
    await reader.open(bookId)
    await wait(1000)
    const first = clock.now()
    await wait(HOUR)
    await reader.jumpTo(chapters[2]!.id)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '【第三章 晴】', '我:@所有人 从第三章开始 …'])
    expect(dividerTimes(reader)).toEqual([first, clock.now()])
    expect((await db.chapters.get(chapters[2]!.id))!.sentAt).toBe(clock.now())
  })

  it('1.0.8 以前进群、没记时间的：正在发的那一章当成上次打开的时候（存下来），前面的往前推 1 到 3 小时', async () => {
    const { db, bookId, chapters, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。'])
    await fillBatch(db, chapters[1]!.id, 0, ['天亮了。'])
    const lastOpened = IMPORTED_AT + 2 * HOUR
    await db.chapters.update(chapters[0]!.id, { sentCount: 1 })
    await db.chapters.update(chapters[1]!.id, { sentCount: 1 })
    await db.books.update(bookId, { activeChapterId: chapters[1]!.id, lastReadAt: lastOpened })
    await wait(10 * HOUR)
    await reader.open(bookId)
    const [one, two] = dividerTimes(reader)
    expect(two).toBe(lastOpened)
    expect((await db.chapters.get(chapters[1]!.id))!.sentAt).toBe(lastOpened)
    expect(lastOpened - one!).toBeGreaterThanOrEqual(HOUR)
    expect(lastOpened - one!).toBeLessThanOrEqual(3 * HOUR)
    expect((await db.chapters.get(chapters[0]!.id))!.sentAt).toBeUndefined() // 前面的每次现算，同样的结果
  })
})
